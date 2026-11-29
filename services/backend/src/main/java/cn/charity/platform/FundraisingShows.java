package cn.charity.platform;

import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ThreadLocalRandom;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class FundraisingShows {
    private final JdbcClient db;
    public FundraisingShows(JdbcClient db) { this.db=db; }
    public record Show(String id,String title,OffsetDateTime startsAt,OffsetDateTime endsAt,boolean open) {}
    public record Audience(List<Integer> occupied,Integer seat,Integer reward) {}
    record Seat(Integer seat,Integer reward) {}
    record State(boolean started,boolean ended,boolean open) {}

    public List<Show> shows() {
        return db.sql("""
            SELECT s.project_id id,v.title,s.starts_at,s.ends_at,p.fundraise_status='OPEN' open
            FROM fundraising_show s JOIN project p ON p.id=s.project_id
            JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
            WHERE s.ends_at>NOW(6)-INTERVAL 1 DAY AND s.starts_at<=NOW(6)+INTERVAL 1 DAY
              AND (p.fundraise_status='OPEN' OR s.starts_at<=NOW(6))
            ORDER BY s.starts_at DESC LIMIT 50
            """).query(Show.class).list();
    }

    public Audience audience(UUID user,UUID project) {
        String id=project.toString();
        var own=db.sql("SELECT seat,reward FROM show_attendance WHERE project_id=:id AND user_id=:user")
            .param("id",id).param("user",user.toString()).query(Seat.class).optional().orElse(new Seat(null,null));
        var occupied=db.sql("SELECT seat FROM show_attendance WHERE project_id=:id ORDER BY seat")
            .param("id",id).query(Integer.class).list();
        return new Audience(occupied,own.seat(),own.reward());
    }

    @Transactional
    public void sit(UUID user,UUID project,Integer seat) {
        if (seat==null || seat<0 || seat>15) throw ApiException.invalid("SHOW_SEAT","请选择有效座位");
        String id=project.toString();
        var state=state(id);
        if (!state.open() || state.ended()) throw ApiException.conflict("SHOW_CLOSED","本场演出已停止入座");
        if (audience(user,project).seat()!=null) return;
        try {
            db.sql("INSERT INTO show_attendance(project_id,user_id,seat) VALUES(:id,:user,:seat)")
                .param("id",id).param("user",user.toString()).param("seat",seat).update();
        } catch (DuplicateKeyException taken) {
            throw ApiException.conflict("SHOW_SEAT_TAKEN","此座位已有观众，请换一个座位");
        }
    }

    @Transactional
    public void leave(UUID user,UUID project) {
        if (state(project.toString()).ended()) throw ApiException.conflict("SHOW_ENDED","演出已经结束");
        db.sql("DELETE FROM show_attendance WHERE project_id=:id AND user_id=:user")
            .param("id",project.toString()).param("user",user.toString()).update();
    }

    @Transactional
    public int reward(UUID user,UUID project) {
        String id=project.toString(), member=user.toString();
        if (!state(id).ended()) throw ApiException.conflict("SHOW_RUNNING","演出结束后可领取成长值");
        var attendee=db.sql("SELECT seat,reward FROM show_attendance WHERE project_id=:id AND user_id=:user FOR UPDATE")
            .param("id",id).param("user",member).query(Seat.class).optional()
            .orElseThrow(()->ApiException.conflict("SHOW_NOT_SEATED","本场入座观众可领取成长值"));
        if (attendee.reward()!=null) return attendee.reward();
        boolean donated=db.sql("""
            SELECT EXISTS(SELECT 1 FROM donation d JOIN channel_project c ON c.id=d.channel_project_id
            JOIN fundraising_show s ON s.project_id=c.project_id
            WHERE c.project_id=:id AND d.user_id=:user AND d.channel_code='MOCK'
              AND d.paid_fen>d.refunded_fen AND d.paid_at BETWEEN s.starts_at-INTERVAL 45 SECOND AND s.ends_at)
            """).param("id",id).param("user",member).query(Boolean.class).single();
        int points=ThreadLocalRandom.current().nextInt(1,101);
        if (donated) points=Math.max(points,ThreadLocalRandom.current().nextInt(1,101));
        db.sql("UPDATE pig SET growth_points=growth_points+:points WHERE user_id=:user")
            .param("points",points).param("user",member).update();
        db.sql("UPDATE show_attendance SET reward=:points WHERE project_id=:id AND user_id=:user")
            .param("points",points).param("id",id).param("user",member).update();
        return points;
    }

    private State state(String id) {
        return db.sql("""
            SELECT s.starts_at<=NOW(6) started,s.ends_at<=NOW(6) ended,p.fundraise_status='OPEN' open
            FROM fundraising_show s JOIN project p ON p.id=s.project_id WHERE s.project_id=:id FOR UPDATE OF s
            """).param("id",id).query(State.class).optional().orElseThrow(ApiException::missing);
    }
}
