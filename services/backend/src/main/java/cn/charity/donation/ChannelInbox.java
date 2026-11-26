package cn.charity.donation;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.UUID;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class ChannelInbox {
    private final JdbcClient db;

    public ChannelInbox(JdbcClient db) { this.db = db; }

    public record Accepted(UUID eventId, String disposition) {}
    record Existing(UUID id, byte[] bodyHash) {}

    @Transactional
    public Accepted accept(MockChannel.Event event, byte[] body) {
        byte[] hash = sha256(body);
        String json = new String(body,StandardCharsets.UTF_8);
        UUID id = UUID.randomUUID();
        try {
            db.sql("""
                INSERT INTO channel_event(id,channel_code,event_ref,body_hash,payload)
                VALUES (:id,'MOCK',:ref,:hash,:payload)
                """).param("id",id.toString()).param("ref",event.eventRef())
                .param("hash",hash).param("payload",json).update();
        } catch (DuplicateKeyException duplicate) {
            return replay(event.eventRef(), hash, json);
        }
        db.sql("INSERT INTO outbox_job(job_type,dedupe_key) VALUES('CHANNEL_EVENT',:id)")
            .param("id",id.toString()).update();
        return new Accepted(id,"ACCEPTED");
    }

    private Accepted replay(String ref, byte[] hash, String json) {
        Existing existing = db.sql("""
            SELECT id,body_hash FROM channel_event WHERE channel_code='MOCK' AND event_ref=:ref
            """).param("ref",ref).query(Existing.class).single();
        if (MessageDigest.isEqual(hash,existing.bodyHash())) return new Accepted(existing.id(),"DUPLICATE");
        db.sql("""
            INSERT INTO channel_event_conflict(original_event_id,body_hash,payload)
            VALUES(:id,:hash,:payload) ON DUPLICATE KEY UPDATE original_event_id=original_event_id
            """).param("id",existing.id().toString()).param("hash",hash).param("payload",json).update();
        return new Accepted(existing.id(),"CONFLICT");
    }

    private byte[] sha256(byte[] body) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(body);
        } catch (NoSuchAlgorithmException error) {
            throw new IllegalStateException("SHA-256 unavailable",error);
        }
    }
}
