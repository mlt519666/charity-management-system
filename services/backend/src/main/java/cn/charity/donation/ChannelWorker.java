package cn.charity.donation;

import java.time.OffsetDateTime;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.ObjectMapper;

@Component
@Profile("local & !prod")
public class ChannelWorker {
    private static final Logger log = LoggerFactory.getLogger(ChannelWorker.class);
    private final JdbcClient db;
    private final TransactionTemplate tx;
    private final ObjectMapper mapper;

    public ChannelWorker(JdbcClient db, TransactionTemplate tx, ObjectMapper mapper) {
        this.db = db;
        this.tx = tx;
        this.mapper = mapper;
    }

    record Job(UUID id, UUID dedupeKey, int attempt) {}
    record Inbound(String payload, OffsetDateTime receivedAt) {}
    record Link(UUID userId, UUID channelProjectId, String projectId, OffsetDateTime expiresAt, boolean syncAllowed, String ageBand) {}
    record Paid(UUID id, long paidFen, long refundedFen) {}
    record Funding(Long unitFen, long targetFen, boolean acceptsPayment) {}

    @Scheduled(fixedDelay = 350)
    public void drain() {
        for (int i = 0; i < 20; i++) {
            if (!Boolean.TRUE.equals(tx.execute(status -> handleNext()))) return;
        }
    }

    private boolean handleNext() {
        var next = db.sql("""
            SELECT id,dedupe_key,attempt FROM outbox_job WHERE job_type='CHANNEL_EVENT'
              AND status IN ('PENDING','RETRY') AND next_run_at<=now()
            ORDER BY next_run_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
            """).query(Job.class).optional();
        if (next.isEmpty()) return false;
        Job job = next.get();
        Inbound inbound = db.sql("SELECT payload,received_at FROM channel_event WHERE id=:id")
            .param("id",job.dedupeKey().toString()).query(Inbound.class).single();
        MockChannel.Event event = mapper.readValue(inbound.payload(),MockChannel.Event.class);
        String result = apply(job,event,inbound.receivedAt());
        if ("WAIT_DEP".equals(result)) {
            db.sql("""
                UPDATE outbox_job SET status=:status,attempt=attempt+1,next_run_at=NOW(6)+INTERVAL 2 SECOND,
                    last_error='PAYMENT_NOT_YET_CONFIRMED' WHERE id=:id
                """).param("status",job.attempt() >= 14 ? "DEAD" : "RETRY").param("id",job.id().toString()).update();
        } else {
            db.sql("UPDATE outbox_job SET status=:status,attempt=attempt+1 WHERE id=:id")
                .param("id",job.id().toString()).param("status","APPLIED".equals(result) ? "DONE" : "DEAD").update();
        }
        String eventStatus = "WAIT_DEP".equals(result) && job.attempt() >= 14 ? "FAILED" : result;
        db.sql("UPDATE channel_event SET status=:status WHERE id=:id").param("status",eventStatus)
            .param("id",job.dedupeKey().toString()).update();
        if ("CONFLICT".equals(eventStatus) || "FAILED".equals(eventStatus)) {
            log.warn("Mock event {} requires review ({})",job.dedupeKey(),eventStatus);
        }
        return true;
    }

    private String apply(Job job, MockChannel.Event event, OffsetDateTime receivedAt) {
        var candidate = db.sql("""
            SELECT h.user_id,h.channel_project_id,c.project_id,h.expires_at,
                NOT EXISTS (SELECT 1 FROM consent_record r JOIN consent_record g ON g.id=h.consent_id
                    WHERE r.user_id=h.user_id AND r.purpose='DONATION_LINK' AND r.action='REVOKE'
                      AND r.occurred_at >= g.occurred_at) sync_allowed,u.age_band
            FROM channel_handoff h JOIN channel_project c ON c.id=h.channel_project_id AND c.channel_code='MOCK'
            JOIN app_user u ON u.id=h.user_id
            WHERE h.id=:id FOR UPDATE OF h
            """).param("id",event.handoffId().toString()).query(Link.class).optional();
        if (candidate.isEmpty()) return "CONFLICT";
        Link link = candidate.get();
        Funding funding = db.sql("""
            SELECT v.unit_fen,v.target_fen,
                   (p.fundraise_status='OPEN' AND :received>=v.starts_at AND :received<v.ends_at) accepts_payment
            FROM project p JOIN project_version v
            ON v.project_id=p.id AND v.revision=p.published_revision
            WHERE p.id=:id FOR UPDATE OF p
            """).param("id",link.projectId()).param("received",receivedAt.toLocalDateTime())
            .query(Funding.class).single();
        var payment = db.sql("""
            SELECT id,paid_fen,refunded_fen FROM donation WHERE source_handoff_id=:id FOR UPDATE
            """).param("id",event.handoffId().toString()).query(Paid.class).optional();
        long amount = event.amount();
        if (funding.unitFen() != null && amount % funding.unitFen() != 0) return "CONFLICT";
        if ("PAY".equals(event.kind())) {
            if (payment.isPresent()) return payment.get().paidFen() == amount ? "APPLIED" : "CONFLICT";
            if (!"ADULT".equals(link.ageBand()) && amount>MockChannel.MINOR_MAX_FEN) return "CONFLICT";
            if (!funding.acceptsPayment() || receivedAt.isAfter(link.expiresAt())) return "CONFLICT";
            if (funding.unitFen() != null && !available(link.projectId(),funding.targetFen(),amount)) return "CONFLICT";
            UUID donation = UUID.randomUUID();
            db.sql("""
                INSERT INTO donation (id,channel_project_id,channel_code,provider_txn,source_handoff_id,user_id,paid_fen,paid_at)
                VALUES (:id,:channel,'MOCK',:ref,:handoff,:user,:amount,:received)
                """).param("id",donation.toString()).param("channel",link.channelProjectId().toString()).param("ref",event.eventRef())
                .param("handoff",event.handoffId().toString()).param("user",link.userId().toString()).param("amount",amount)
                .param("received",receivedAt.toLocalDateTime()).update();
            addEntry(job,donation,"PAY",amount,receivedAt);
            if (link.syncAllowed()) {
                db.sql("""
                    INSERT INTO donation_memory (donation_id,user_id,occurred_at)
                    VALUES (:donation,:user,:received)
                    """).param("donation",donation.toString()).param("user",link.userId().toString()).param("received",receivedAt.toLocalDateTime()).update();
            }
            return "APPLIED";
        }
        if (payment.isEmpty()) return "WAIT_DEP";
        Paid paid = payment.get();
        if (amount > paid.paidFen() - paid.refundedFen()) return "CONFLICT";
        db.sql("""
            INSERT INTO donation_refund(donation_id,channel_code,provider_ref,refund_fen,confirmed_at)
            VALUES(:id,'MOCK',:ref,:amount,:received)
            """).param("id",paid.id().toString()).param("ref",event.eventRef()).param("amount",amount)
            .param("received",receivedAt.toLocalDateTime()).update();
        db.sql("UPDATE donation SET refunded_fen=refunded_fen+:amount WHERE id=:id")
            .param("amount",amount).param("id",paid.id().toString()).update();
        db.sql("UPDATE donation_ticket SET state='VOID' WHERE donation_id=:id AND state='ISSUED'")
            .param("id",paid.id().toString()).update();
        addEntry(job,paid.id(),"REFUND",-amount,receivedAt);
        return "APPLIED";
    }

    private boolean available(String project,long target,long amount) {
        long net = db.sql("""
            SELECT COALESCE(SUM(d.paid_fen-d.refunded_fen),0)
            FROM donation d JOIN channel_project c ON c.id=d.channel_project_id WHERE c.project_id=:id
            """).param("id",project).query(Long.class).single();
        return amount <= target-net;
    }

    private void addEntry(Job job, UUID donation, String kind, long delta, OffsetDateTime receivedAt) {
        db.sql("""
            INSERT INTO finance_entry(donation_id,event_id,kind,delta_fen,effective_at)
            VALUES(:donation,:event,:kind,:delta,:received)
            """).param("donation",donation.toString()).param("event",job.dedupeKey().toString()).param("kind",kind).param("delta",delta)
            .param("received",receivedAt.toLocalDateTime()).update();
    }
}
