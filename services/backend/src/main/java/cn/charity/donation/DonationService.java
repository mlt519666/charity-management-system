package cn.charity.donation;

import cn.charity.platform.ApiException;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class DonationService {
    private final JdbcClient db;

    public DonationService(JdbcClient db) { this.db = db; }

    public record Handoff(UUID id, UUID projectId, UUID channelProjectId, UUID consentId, OffsetDateTime expiresAt,
                          String projectTitle, String organization, String ageBand, String unitFen, boolean acceptsPayment) {}
    public record HandoffView(UUID handoffId, String url, OffsetDateTime expiresAt) {}
    public record Receipt(UUID id, UUID handoffId, UUID projectId, String title, String status,
                          String paidFen, String refundedFen, String netFen, OffsetDateTime paidAt) {}
    public record Result(String status, Receipt donation, String projectTitle, String organization, String ageBand, String unitFen) {}

    private static final String HANDOFF_SELECT = """
        SELECT h.id,c.project_id,h.channel_project_id,h.consent_id,h.expires_at,v.title project_title,o.name organization,u.age_band,v.unit_fen,
               (p.fundraise_status='OPEN' AND NOW(6)>=v.starts_at AND NOW(6)<v.ends_at) accepts_payment
        FROM channel_handoff h JOIN channel_project c ON c.id=h.channel_project_id
        JOIN project p ON p.id=c.project_id JOIN organization o ON o.id=p.org_id JOIN app_user u ON u.id=h.user_id
        JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
        WHERE h.user_id=:user
        """;
    private static final String RECEIPT_SELECT = """
        SELECT d.id,d.source_handoff_id handoff_id,c.project_id,v.title,
            CASE WHEN d.refunded_fen = d.paid_fen THEN 'REFUNDED'
                 WHEN d.refunded_fen > 0 THEN 'PARTIALLY_REFUNDED' ELSE 'CONFIRMED' END status,
            d.paid_fen,d.refunded_fen,(d.paid_fen-d.refunded_fen) net_fen,d.paid_at
        FROM donation d JOIN donation_memory m ON m.donation_id=d.id AND m.user_id=d.user_id
        JOIN channel_project c ON c.id=d.channel_project_id
        JOIN project p ON p.id=c.project_id
        JOIN project_version v ON (v.project_id,v.revision)=(p.id,p.published_revision)
        WHERE m.user_id=:user
        """;

    public UUID grantDemoConsent(UUID user) {
        UUID id = UUID.randomUUID();
        int inserted = db.sql("""
            INSERT INTO consent_record (id,user_id,purpose,doc_version,action)
            SELECT :id,id,'DONATION_LINK','local-v1','GRANT' FROM app_user
            WHERE id=:user AND status='ACTIVE'
            """).param("id",id.toString()).param("user",user.toString()).update();
        if (inserted == 0) throw ApiException.missing();
        return id;
    }

    @Transactional
    public HandoffView handoff(UUID user, UUID project, UUID key, UUID consent) {
        db.sql("SELECT id FROM app_user WHERE id=:user AND status='ACTIVE' FOR UPDATE")
            .param("user",user.toString()).query(UUID.class).optional().orElseThrow(ApiException::missing);
        var prior = db.sql(HANDOFF_SELECT + " AND h.idem_key=:key")
            .param("user",user.toString()).param("key",key.toString()).query(Handoff.class).optional();
        if (prior.isPresent()) {
            Handoff existing = prior.get();
            if (!existing.projectId().equals(project) || !existing.consentId().equals(consent)) {
                throw ApiException.conflict("IDEMPOTENCY_CONFLICT","同一请求键已用于其他跳转");
            }
            return view(existing);
        }
        boolean authorized = db.sql("""
            SELECT EXISTS (SELECT 1 FROM consent_record
                WHERE id=:consent AND user_id=:user AND purpose='DONATION_LINK' AND action='GRANT'
                  AND NOT EXISTS (SELECT 1 FROM consent_record r
                    WHERE r.user_id=:user AND r.purpose='DONATION_LINK' AND r.action='REVOKE'
                      AND r.occurred_at >= consent_record.occurred_at))
            """).param("consent",consent.toString()).param("user",user.toString()).query(Boolean.class).single();
        if (!authorized) throw ApiException.invalid("CONSENT_REQUIRED","请先同意同步本次模拟捐赠");
        UUID channelProject = db.sql("""
            SELECT c.id FROM project p JOIN organization o ON o.id=p.org_id
            JOIN project_version v ON (v.project_id,v.revision)=(p.id,p.published_revision)
            JOIN channel_project c ON c.project_id=p.id AND c.channel_code='MOCK' AND c.state='ACTIVE'
            WHERE p.id=:project AND p.fundraise_status='OPEN' AND o.status='VERIFIED'
              AND now()>=v.starts_at AND now()<v.ends_at
              AND (v.funding_mode='AMOUNT' OR v.target_fen>
                  (SELECT COALESCE(SUM(d.paid_fen-d.refunded_fen),0)
                   FROM donation d JOIN channel_project cp ON cp.id=d.channel_project_id WHERE cp.project_id=p.id))
            FOR SHARE OF p,c,o
            """).param("project",project.toString()).query(UUID.class).optional()
            .orElseThrow(() -> ApiException.conflict("PROJECT_NOT_OPEN","项目当前不接受模拟捐赠"));
        UUID id = UUID.randomUUID();
        OffsetDateTime expires = OffsetDateTime.now(ZoneOffset.UTC).plusMinutes(15).withNano(0);
        db.sql("""
            INSERT INTO channel_handoff(id,channel_project_id,user_id,consent_id,idem_key,expires_at)
            VALUES(:id,:channel,:user,:consent,:key,:expires)
            """).param("id",id.toString()).param("channel",channelProject.toString())
            .param("user",user.toString()).param("consent",consent.toString())
            .param("key",key.toString()).param("expires",expires.toLocalDateTime()).update();
        return new HandoffView(id,"/channel?handoff=" + id,expires);
    }

    private HandoffView view(Handoff handoff) {
        return new HandoffView(handoff.id(),"/channel?handoff=" + handoff.id(),handoff.expiresAt());
    }

    public Handoff ownedHandoff(UUID user, UUID handoff) {
        return db.sql(HANDOFF_SELECT + " AND h.id=:handoff").param("user",user.toString()).param("handoff",handoff.toString())
            .query(Handoff.class).optional().orElseThrow(ApiException::missing);
    }

    public Result result(UUID user, UUID handoff) {
        Handoff context=ownedHandoff(user,handoff);
        var donation=db.sql(RECEIPT_SELECT + " AND d.source_handoff_id=:handoff").param("user",user.toString())
            .param("handoff",handoff.toString()).query(Receipt.class).optional();
        if (donation.isPresent()) {
            Receipt receipt=donation.get();
            return new Result(receipt.status(),receipt,context.projectTitle(),context.organization(),context.ageBand(),context.unitFen());
        }
        if (!context.acceptsPayment() || OffsetDateTime.now().isAfter(context.expiresAt())) {
            return new Result("FAILED",null,context.projectTitle(),context.organization(),context.ageBand(),context.unitFen());
        }
        String state=db.sql("""
            SELECT status FROM channel_event WHERE channel_code='MOCK' AND event_ref=:ref
            """).param("ref","pay-"+handoff).query(String.class).optional().orElse("RECEIVED");
        return new Result(List.of("CONFLICT","FAILED").contains(state)?"FAILED":"PENDING",
            null,context.projectTitle(),context.organization(),context.ageBand(),context.unitFen());
    }

    public void ensurePaymentAllowed(UUID user, UUID id) {
        Handoff handoff=ownedHandoff(user,id);
        boolean expired=OffsetDateTime.now().isAfter(handoff.expiresAt());
        if (!expired && handoff.acceptsPayment()) return;
        var confirmed=db.sql("SELECT id FROM donation WHERE source_handoff_id=:id")
            .param("id",id.toString()).query(UUID.class).optional();
        if (confirmed.isPresent()) return;
        if (!handoff.acceptsPayment()) throw ApiException.conflict("PROJECT_NOT_OPEN","项目已停止募集，不能继续支付");
        throw ApiException.conflict("HANDOFF_EXPIRED","跳转已过期，请回到项目重试");
    }

    public Receipt receipt(UUID user, UUID donation) {
        return db.sql(RECEIPT_SELECT + " AND d.id=:donation").param("user",user.toString()).param("donation",donation.toString())
            .query(Receipt.class).optional().orElseThrow(ApiException::missing);
    }

    public List<Receipt> timeline(UUID user) {
        return db.sql(RECEIPT_SELECT + " ORDER BY d.paid_at DESC,d.id DESC LIMIT 50")
            .param("user",user.toString()).query(Receipt.class).list();
    }
}
