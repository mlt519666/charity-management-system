package cn.charity.platform;

import cn.charity.donation.MockChannel;
import cn.charity.project.ProjectWorkflow;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class LocalOperations {
    private final JdbcClient db;
    private final ProjectWorkflow audit;
    private final MockChannel channel;

    public LocalOperations(JdbcClient db, ProjectWorkflow audit, MockChannel channel) {
        this.db=db;
        this.audit=audit;
        this.channel=channel;
    }

    public record Privacy(String id, String pigNumber, String nickname, String ageBand, boolean donationAnonymous, boolean plazaVisible,
                          boolean interactionAllowed, long revision) {}
    public record PrivacyInput(boolean donationAnonymous, boolean plazaVisible, boolean interactionAllowed, long revision) {}
    public record PostInput(String kind,String body,String signature,Boolean isPublic) {}
    public record Post(String id,String kind,String body,String signature,boolean isPublic,String state,long reactions,OffsetDateTime createdAt) {}
    public record ReportInput(String kind,String body,UUID projectId,UUID postId) {}
    public record Report(String id,String caseKind,String body,String state,String resolution,OffsetDateTime createdAt) {}
    public record Resolve(String state,String resolution) {}
    public record Ticket(String id,String title,String state,String netFen,OffsetDateTime issuedAt) {}
    public record Ledger(String id,String title,String transactionRef,String paidFen,String refundedFen,
                         String netFen,OffsetDateTime paidAt) {}
    public record User(String id,String accountName,String nickname,String ageBand,String status,int points,boolean plazaVisible) {}
    public record Audit(String id,String actorRef,String actionCode,String targetRef,String state,OffsetDateTime recordedAt) {}
    public record Reconciliation(long payments,long refunds,String donationNetFen,String ledgerNetFen,long differences) {}
    public record Donor(String reference,String amountFen,OffsetDateTime paidAt) {}
    public record FeedingHistory(String id,int points,OffsetDateTime occurredAt) {}
    public record GrowthInput(Integer pointsPerFeed) {}
    record DonationTarget(String sourceHandoffId,long paidFen,long refundedFen) {}

    private static final String POSTS = """
        SELECT p.id,p.kind,p.body,p.signature,p.is_public,IF(p.is_public,p.state,'PRIVATE') state,p.created_at,
               (SELECT COUNT(*) FROM plaza_reaction r WHERE r.post_id=p.id) reactions
        FROM plaza_post p
        """;
    private static final String REPORTS = """
        SELECT id,case_kind,body,state,resolution,created_at FROM support_ticket
        """;
    private static final String TICKETS = """
        SELECT t.donation_id id,v.title,t.state,d.paid_fen-d.refunded_fen net_fen,t.issued_at
        FROM donation_ticket t JOIN donation d ON d.id=t.donation_id
        JOIN channel_project c ON c.id=d.channel_project_id JOIN project p ON p.id=c.project_id
        JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
        """;
    private static final String LEDGER = """
        SELECT d.id,v.title,d.provider_txn transaction_ref,d.paid_fen,d.refunded_fen,
               d.paid_fen-d.refunded_fen net_fen,d.paid_at
        FROM donation d JOIN channel_project c ON c.id=d.channel_project_id
        JOIN project p ON p.id=c.project_id
        JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
        """;

    public Privacy privacy(UUID user) {
        return db.sql("""
            SELECT u.id,n.pig_number,u.nickname,u.age_band,p.donation_anonymous,p.plaza_visible,p.interaction_allowed,p.revision
            FROM user_privacy p JOIN app_user u ON u.id=p.user_id
            JOIN pig_public_identity n ON n.user_id=u.id WHERE p.user_id=:id
            """).param("id",user.toString()).query(Privacy.class).optional().orElseThrow(ApiException::missing);
    }

    @Transactional
    public Privacy setPrivacy(UUID user, PrivacyInput input) {
        active(user);
        var current = privacy(user);
        boolean adult = "ADULT".equals(current.ageBand());
        int updated=db.sql("""
            UPDATE user_privacy SET donation_anonymous=:anonymous,plaza_visible=:visible,
              interaction_allowed=:interactions,revision=revision+1
            WHERE user_id=:id AND revision=:revision
            """).param("anonymous",input.donationAnonymous() || !adult).param("visible",input.plazaVisible())
            .param("interactions",input.interactionAllowed()).param("id",user.toString())
            .param("revision",input.revision()).update();
        if (updated!=1) throw ApiException.conflict("PRIVACY_CHANGED","设置已更新，请刷新后重试");
        if (!input.plazaVisible()) leave(user);
        return privacy(user);
    }

    public long online() {
        return db.sql("""
            SELECT COUNT(*) FROM plaza_presence p JOIN user_privacy up ON up.user_id=p.user_id
            JOIN app_user u ON u.id=p.user_id
            WHERE up.plaza_visible AND u.status='ACTIVE' AND p.last_seen>NOW(6)-INTERVAL 90 SECOND
            """).query(Long.class).single();
    }

    @Transactional
    public Map<String,Object> enter(UUID user,RiverInput input) {
        active(user);
        var profile=privacy(user);
        if (!profile.plazaVisible()) return Map.of("online",online(),"peers",List.of());
        double distance=input==null?4:input.distance();
        double offset=input==null?7.2:input.offset();
        if (!Double.isFinite(distance) || distance<0 || distance>1000000 || !Double.isFinite(offset) || offset<3.9 || offset>9.2)
            throw ApiException.invalid("RIVER_POSITION","河岸位置超出范围");
        String actor=user.toString();
        String target=input==null || input.target()==null?null:input.target().toString();
        if (target!=null) {
            if (!profile.interactionAllowed() || actor.equals(target) || !List.of("NUDGE","HOP").contains(input.gesture()==null?"":input.gesture()))
                throw ApiException.invalid("RIVER_GESTURE","无法进行此互动");
            if (!db.sql("""
                SELECT EXISTS(SELECT 1 FROM plaza_presence p JOIN user_privacy q ON q.user_id=p.user_id
                JOIN app_user u ON u.id=p.user_id AND u.status='ACTIVE'
                WHERE p.user_id=:target AND q.plaza_visible AND q.interaction_allowed
                  AND POW(p.river_distance-:distance,2)+POW(p.bank_offset-:offset,2)<=22.09
                  AND p.last_seen>NOW(6)-INTERVAL 15 SECOND)
                """).param("target",target).param("distance",distance).param("offset",offset).query(Boolean.class).single())
                throw ApiException.conflict("RIVER_PEER_AWAY","这只小猪已经走远或关闭了互动");
        }
        db.sql("""
            INSERT INTO plaza_presence(user_id,last_seen,river_distance,bank_offset) VALUES(:id,NOW(6),:distance,:offset)
            ON DUPLICATE KEY UPDATE last_seen=NOW(6),river_distance=:distance,bank_offset=:offset
            """).param("id",actor).param("distance",distance).param("offset",offset).update();
        Long gestureDelay=null;
        if (target!=null) {
            int acted=db.sql("""
                UPDATE plaza_presence SET gesture=:gesture,gesture_target=:target,
                    gesture_at=NOW(6)+INTERVAL 2500000 MICROSECOND
                WHERE user_id=:id AND (gesture_at IS NULL OR gesture_at<NOW(6)-INTERVAL 2 SECOND)
                """).param("id",actor).param("gesture",input.gesture()).param("target",target).update();
            if (acted==0) throw ApiException.conflict("RIVER_WAIT","等一小会儿再打招呼");
            db.sql("INSERT INTO river_interaction(actor_id,target_id,gesture) VALUES(:actor,:target,:gesture)")
                .param("actor",actor).param("target",target).param("gesture",input.gesture()).update();
            gestureDelay=db.sql("""
                SELECT TIMESTAMPDIFF(MICROSECOND,NOW(6),gesture_at) DIV 1000
                FROM plaza_presence WHERE user_id=:actor
                """).param("actor",actor).query(Long.class).single();
        }
        var peers=db.sql("""
            SELECT p.user_id id,n.pig_number,u.nickname,g.growth_points points,g.worn_outfit outfit,p.river_distance distance,p.bank_offset offset,
                   q.interaction_allowed interactive,
                   IF(p.gesture_target=:id AND p.gesture_at>NOW(6)-INTERVAL 1 SECOND,p.gesture,NULL) gesture,
                   IF(p.gesture_target=:id AND p.gesture_at>NOW(6)-INTERVAL 1 SECOND,p.gesture_at,NULL) gesture_at,
                   IF(p.gesture_target=:id,TIMESTAMPDIFF(MICROSECOND,NOW(6),p.gesture_at) DIV 1000,NULL) gesture_delay_ms
            FROM plaza_presence p JOIN app_user u ON u.id=p.user_id AND u.status='ACTIVE'
            JOIN pig g ON g.user_id=u.id JOIN pig_public_identity n ON n.user_id=u.id
            JOIN user_privacy q ON q.user_id=u.id AND q.plaza_visible
            WHERE p.user_id<>:id AND p.last_seen>NOW(6)-INTERVAL 15 SECOND AND ABS(p.river_distance-:distance)<=32
            ORDER BY ABS(p.river_distance-:distance),p.user_id LIMIT 16
            """).param("id",actor).param("distance",distance).query(RiverPeer.class).list();
        var dance = profile.interactionAllowed() ? nearbyDance(actor) : null;
        var result=new java.util.HashMap<String,Object>();
        result.put("online",online());
        result.put("peers",peers);
        if (dance!=null) result.put("dance",dance);
        if (profile.interactionAllowed()) result.put("invitations",danceInvitations(actor));
        if (gestureDelay!=null) result.put("gestureDelayMs",gestureDelay);
        return result;
    }

    public record DanceInput(UUID id) {}
    public record DanceInvite(String id,String senderId,String recipientId,String nickname) {}
    record InvitePair(UUID senderId,UUID recipientId) {}
    public record Friend(String id,String pigNumber,String nickname,boolean online,boolean nearby,
                         boolean canInvite,String inviteId,String inviteState) {}

    private static final String AVAILABLE_FRIEND = """
        from plaza_presence own cross join plaza_presence peer
        join user_privacy mine on mine.user_id=own.user_id AND mine.plaza_visible AND mine.interaction_allowed
        join user_privacy theirs on theirs.user_id=peer.user_id AND theirs.plaza_visible AND theirs.interaction_allowed
        where own.user_id=:actor AND peer.user_id=f.friend_id
          AND own.last_seen>NOW(6)-INTERVAL 15 SECOND AND peer.last_seen>NOW(6)-INTERVAL 15 SECOND
          AND POW(own.river_distance-peer.river_distance,2)+POW(own.bank_offset-peer.bank_offset,2)<=64
        """;

    public List<Friend> friends(UUID user) {
        return db.sql("""
            WITH roster AS (
                SELECT u.id,n.pig_number,u.nickname,peer.user_id IS NOT NULL online,
                       COALESCE(POW(own.river_distance-peer.river_distance,2)+POW(own.bank_offset-peer.bank_offset,2)<=64,FALSE) nearby,
                       mine.interaction_allowed AND theirs.interaction_allowed interactive,
                       i.id invite_id,
                       IF(i.state='PENDING' AND i.expires_at<=NOW(6),'EXPIRED',i.state) invite_state,
                       i.expires_at
                FROM river_friend f JOIN app_user u ON u.id=f.friend_id AND u.status='ACTIVE'
                JOIN pig_public_identity n ON n.user_id=u.id
                JOIN user_privacy theirs ON theirs.user_id=u.id
                JOIN user_privacy mine ON mine.user_id=f.user_id
                LEFT JOIN plaza_presence peer ON peer.user_id=u.id AND theirs.plaza_visible AND peer.last_seen>NOW(6)-INTERVAL 15 SECOND
                LEFT JOIN plaza_presence own ON own.user_id=f.user_id AND mine.plaza_visible AND own.last_seen>NOW(6)-INTERVAL 15 SECOND
                LEFT JOIN river_dance_invite i ON i.sender_id=f.user_id AND i.recipient_id=f.friend_id
                WHERE f.user_id=:actor
            )
            SELECT id,pig_number,nickname,online,nearby,invite_id,invite_state,
                   nearby AND interactive AND (invite_id IS NULL OR invite_state='WITHDRAWN' OR expires_at<=NOW(6)) can_invite
            FROM roster ORDER BY nearby DESC,online DESC,nickname,id
            """).param("actor",user.toString()).query(Friend.class).list();
    }

    private List<DanceInvite> danceInvitations(String actor) {
        return db.sql("""
            SELECT i.id,i.sender_id,i.recipient_id,u.nickname
            FROM river_dance_invite i
            JOIN app_user u ON u.id=IF(i.sender_id=:actor,i.recipient_id,i.sender_id) AND u.status='ACTIVE'
            WHERE (i.sender_id=:actor OR i.recipient_id=:actor) AND i.state='PENDING' AND i.expires_at>NOW(6)
            ORDER BY i.expires_at,i.id LIMIT 30
            """).param("actor",actor).query(DanceInvite.class).list();
    }

    @Transactional
    public DanceInvite inviteDance(UUID user,UUID friend) {
        active(user);
        if (friend==null || user.equals(friend)) throw ApiException.invalid("DANCE_FRIEND","请选择好友");
        String actor=user.toString(), target=friend.toString();
        if (!db.sql("""
            SELECT EXISTS(SELECT 1 FROM river_friend f JOIN app_user u ON u.id=f.friend_id AND u.status='ACTIVE'
            WHERE f.user_id=:actor AND f.friend_id=:target AND EXISTS(SELECT 1
            """ + AVAILABLE_FRIEND + "))").param("actor",actor).param("target",target).query(Boolean.class).single())
            throw ApiException.conflict("DANCE_FRIEND_AWAY","好友需要在附近在线，且双方开启广场互动");
        db.sql("""
            INSERT INTO river_dance_invite(sender_id,recipient_id,id,expires_at,state)
            VALUES(:actor,:target,:id,NOW(6)+INTERVAL 60 SECOND,'PENDING')
            ON DUPLICATE KEY UPDATE
              id=IF(expires_at<=NOW(6) OR state='WITHDRAWN',:id,id),
              expires_at=IF(id=:id,NOW(6)+INTERVAL 60 SECOND,expires_at),
              state=IF(id=:id,'PENDING',state)
            """).param("actor",actor).param("target",target).param("id",UUID.randomUUID().toString()).update();
        return db.sql("""
            SELECT i.id,i.sender_id,i.recipient_id,u.nickname FROM river_dance_invite i
            JOIN app_user u ON u.id=i.recipient_id
            WHERE i.sender_id=:actor AND i.recipient_id=:target AND i.state='PENDING'
            """).param("actor",actor).param("target",target).query(DanceInvite.class).optional()
            .orElseThrow(()->ApiException.conflict("DANCE_INVITE_WAIT","请稍后再邀请这位好友"));
    }

    public void withdrawDanceInvite(UUID user,UUID id) {
        if (db.sql("""
            UPDATE river_dance_invite SET state='WITHDRAWN'
            WHERE id=:id AND sender_id=:user AND state='PENDING' AND expires_at>NOW(6)
            """).param("id",id.toString()).param("user",user.toString()).update()!=1)
            throw ApiException.conflict("DANCE_INVITE_CLOSED","只能撤回尚未处理且未超时的邀请");
    }

    @Transactional
    public void respondToDanceInvite(UUID user,UUID id,boolean accept) {
        var pair=db.sql("""
            SELECT sender_id,recipient_id FROM river_dance_invite
            WHERE id=:id AND recipient_id=:user AND expires_at>NOW(6) AND state='PENDING' FOR UPDATE
            """).param("id",id.toString()).param("user",user.toString()).query(InvitePair.class).optional()
            .orElseThrow(()->ApiException.conflict("DANCE_INVITE_CLOSED","邀请已失效或已经处理"));
        if (accept) {
            // Hold both player locations in a consistent order, including when they cross-invite.
            var present=db.sql("SELECT user_id FROM plaza_presence WHERE user_id IN (:sender,:recipient) ORDER BY user_id FOR UPDATE")
                .param("sender",pair.senderId().toString()).param("recipient",user.toString()).query(String.class).list();
            if (present.size()!=2) throw ApiException.conflict("DANCE_FRIEND_AWAY","好友已经离开河岸");
            var leader=dance(pair.senderId(),new DanceInput(null));
            var joined=dance(user,new DanceInput(UUID.fromString(leader.id())));
            if (!leader.id().equals(joined.id()))
                throw ApiException.conflict("DANCE_ALREADY_JOINED","请结束当前共舞后再接受邀请");
        }
        db.sql("UPDATE river_dance_invite SET state=:state WHERE id=:id")
            .param("state",accept?"ACCEPTED":"DECLINED").param("id",id.toString()).update();
    }
    public record Dance(String id,String leaderId,String nickname,long durationMs,long remainingMs,List<String> members) {}
    record DanceRow(String id,String leaderId,String nickname,long durationMs,long remainingMs) {}
    private static final String DANCE = """
        SELECT d.id,d.leader_id,u.nickname,
               TIMESTAMPDIFF(MICROSECOND,d.starts_at,d.ends_at) DIV 1000 duration_ms,
               TIMESTAMPDIFF(MICROSECOND,NOW(6),d.ends_at) DIV 1000 remaining_ms
        FROM river_dance d JOIN app_user u ON u.id=d.leader_id AND u.status='ACTIVE'
        JOIN user_privacy q ON q.user_id=d.leader_id AND q.plaza_visible AND q.interaction_allowed
        JOIN plaza_presence leader ON leader.user_id=d.leader_id
        JOIN plaza_presence own ON own.user_id=:user
        WHERE d.ends_at>NOW(6) AND leader.last_seen>NOW(6)-INTERVAL 15 SECOND
          AND own.last_seen>NOW(6)-INTERVAL 15 SECOND
        """;
    private static final String DANCE_DISTANCE =
        " AND POW(leader.river_distance-own.river_distance,2)+POW(leader.bank_offset-own.bank_offset,2)<=64";

    private Dance nearbyDance(String actor) {
        return db.sql(DANCE + """
              AND (EXISTS(SELECT 1 FROM river_dance_member m WHERE m.dance_id=d.id AND m.user_id=:user)
                OR POW(leader.river_distance-own.river_distance,2)+POW(leader.bank_offset-own.bank_offset,2)<=64)
            ORDER BY EXISTS(SELECT 1 FROM river_dance_member m WHERE m.dance_id=d.id AND m.user_id=:user) DESC,
                     d.starts_at,d.id LIMIT 1
            """).param("user",actor).query(DanceRow.class).optional().map(this::danceView).orElse(null);
    }

    @Transactional
    public Dance dance(UUID user,DanceInput input) {
        String actor=user.toString();
        db.sql("SELECT user_id FROM plaza_presence WHERE user_id=:id FOR UPDATE")
            .param("id",actor).query(String.class).optional()
            .orElseThrow(()->ApiException.conflict("DANCE_LOCATION","请先进入河岸"));
        active(user);
        var profile=privacy(user);
        if (!profile.plazaVisible() || !profile.interactionAllowed())
            throw ApiException.conflict("DANCE_PRIVACY","请先开启广场在线和互动");
        Dance current=nearbyDance(actor);
        if (current!=null && current.members().contains(actor)) return current;
        String id;
        if (input.id()==null) {
            id=UUID.randomUUID().toString();
            db.sql("""
                INSERT INTO river_dance(id,leader_id,starts_at,ends_at)
                VALUES(:id,:user,NOW(6),NOW(6)+INTERVAL 32 SECOND)
                """).param("id",id).param("user",actor).update();
        } else {
            id=input.id().toString();
        }
        var row = db.sql(DANCE + " AND d.id=:id " + DANCE_DISTANCE + " FOR UPDATE OF d")
            .param("id",id).param("user",actor).query(DanceRow.class).optional()
            .orElseThrow(()->ApiException.conflict("DANCE_AWAY","共舞已结束或发起者走远了"));
        db.sql("INSERT INTO river_dance_member(dance_id,user_id) VALUES(:id,:user)")
            .param("id",id).param("user",actor).update();
        if (!actor.equals(row.leaderId())) {
            db.sql("INSERT INTO river_interaction(actor_id,target_id,gesture) VALUES(:actor,:leader,'DANCE')")
                .param("actor",actor).param("leader",row.leaderId()).update();
        }
        return danceView(row);
    }

    private Dance danceView(DanceRow row) {
        var members=db.sql("""
            SELECT m.user_id FROM river_dance_member m JOIN app_user u ON u.id=m.user_id AND u.status='ACTIVE'
            JOIN user_privacy p ON p.user_id=m.user_id AND p.plaza_visible AND p.interaction_allowed
            WHERE m.dance_id=:id ORDER BY m.user_id
            """).param("id",row.id()).query(String.class).list();
        return new Dance(row.id(),row.leaderId(),row.nickname(),row.durationMs(),row.remainingMs(),members);
    }

    public record RiverInput(double distance,double offset,UUID target,String gesture) {}
    public record Interaction(long id,String nickname,String gesture,OffsetDateTime occurredAt) {}
    public record RiverContact(String id,String pigNumber,String username,String nickname,boolean added) {}

    public List<Interaction> interactions(UUID user) {
        return db.sql("""
            SELECT i.id,u.nickname,i.gesture,i.occurred_at
            FROM river_interaction i JOIN app_user u ON u.id=IF(i.actor_id=:id,i.target_id,i.actor_id)
            WHERE i.actor_id=:id OR i.target_id=:id
            ORDER BY i.occurred_at DESC,i.id DESC LIMIT 50
            """).param("id",user.toString()).query(Interaction.class).list();
    }

    public List<RiverContact> contacts(UUID user,String query) {
        active(user);
        String term=ProjectWorkflow.required(query,40,"用户名或小猪编号");
        boolean exact=term.matches("(?i)[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}");
        boolean number=term.matches("(?i)p[0-9]{8}-[0-9]{4,}");
        return db.sql("""
            SELECT u.id,n.pig_number,a.account_name username,u.nickname,(f.friend_id IS NOT NULL) added
            FROM app_user u JOIN user_privacy p ON p.user_id=u.id AND p.plaza_visible
            JOIN pig_public_identity n ON n.user_id=u.id
            LEFT JOIN local_account a ON a.user_id=u.id
            LEFT JOIN river_friend f ON f.friend_id=u.id AND f.user_id=:user
            WHERE u.status='ACTIVE' AND u.id<>:user AND (
                (:exact AND u.id=LOWER(:term)) OR (:number AND n.pig_number=UPPER(:term)) OR
                (NOT :exact AND NOT :number AND (LOCATE(LOWER(:term),a.account_name)>0 OR LOCATE(LOWER(:term),LOWER(u.nickname))>0))
            )
            ORDER BY u.nickname,u.id LIMIT 15
            """).param("user",user.toString()).param("exact",exact).param("number",number).param("term",term).query(RiverContact.class).list();
    }

    public void addFriend(UUID user,UUID target) {
        active(user);
        if (user.equals(target)) throw ApiException.invalid("FRIEND_INVALID","不能添加自己");
        db.sql("""
            INSERT INTO river_friend(user_id,friend_id)
            SELECT :user,u.id FROM app_user u JOIN user_privacy p ON p.user_id=u.id AND p.plaza_visible
            WHERE u.id=:target AND u.status='ACTIVE'
            ON DUPLICATE KEY UPDATE river_friend.user_id=river_friend.user_id
            """).param("user",user.toString()).param("target",target.toString()).update();
        if (!db.sql("SELECT EXISTS(SELECT 1 FROM river_friend WHERE user_id=:user AND friend_id=:target)")
            .param("user",user.toString()).param("target",target.toString()).query(Boolean.class).single())
            throw ApiException.missing();
    }

    public record RiverPeer(String id,String pigNumber,String nickname,int points,String outfit,double distance,double offset,boolean interactive,
                            String gesture,OffsetDateTime gestureAt,Long gestureDelayMs) {}

    public void leave(UUID user) {
        db.sql("DELETE FROM plaza_presence WHERE user_id=:id").param("id",user.toString()).update();
    }

    public List<Post> posts(UUID user,boolean staff) {
        if (staff) return db.sql(POSTS+" WHERE p.is_public ORDER BY (p.state='SUBMITTED') DESC,p.created_at DESC,p.id LIMIT 100")
            .query(Post.class).list();
        if (user!=null) return db.sql(POSTS+" WHERE p.user_id=:id ORDER BY p.created_at DESC,p.id LIMIT 50")
            .param("id",user.toString()).query(Post.class).list();
        return db.sql(POSTS+"""
            JOIN app_user u ON u.id=p.user_id AND u.status='ACTIVE'
            WHERE p.is_public AND p.state='PUBLISHED' AND (p.kind='WISH' OR p.published_at>NOW(6)-INTERVAL 24 HOUR)
            ORDER BY p.published_at DESC,p.id LIMIT 60
            """).query(Post.class).list();
    }

    @Transactional
    public Map<String,String> post(UUID user,PostInput input) {
        active(user);
        if (!privacy(user).interactionAllowed()) throw ApiException.conflict("INTERACTION_OFF","请先开启广场互动权限");
        if (!("WISH".equals(input.kind()) || "LAMP".equals(input.kind()))) {
            throw ApiException.invalid("POST_KIND_INVALID","请选择许愿或河灯");
        }
        String body=ProjectWorkflow.required(input.body(),300,"内容");
        String signature=input.signature()==null?"":input.signature().strip();
        if (signature.length()>36) throw ApiException.invalid("SIGNATURE_TOO_LONG","署名最多 36 个字符");
        boolean isPublic=!Boolean.FALSE.equals(input.isPublic());
        String id=UUID.randomUUID().toString();
        boolean publish=isPublic && "LAMP".equals(input.kind());
        if ("LAMP".equals(input.kind())) checkCommunityText(body,signature);
        String state=publish?"PUBLISHED":"SUBMITTED";
        db.sql("""
            INSERT INTO plaza_post(id,user_id,kind,body,signature,is_public,state,published_at)
            VALUES(:id,:user,:kind,:body,:signature,:public,:state,IF(:publish,NOW(6),NULL))
            """)
            .param("id",id).param("user",user.toString()).param("kind",input.kind()).param("body",body)
            .param("signature",signature).param("public",isPublic).param("state",state).param("publish",publish).update();
        return Map.of("id",id,"state",isPublic?state:"PRIVATE");
    }

    public record LanternComment(String id,String postId,String nickname,String body,boolean hidden,OffsetDateTime createdAt) {}

    public List<LanternComment> comments(UUID post) {
        String columns="SELECT c.id,c.post_id,u.nickname,c.body,c.hidden,c.created_at FROM lantern_comment c JOIN app_user u ON u.id=c.user_id";
        if(post==null) return db.sql(columns+" ORDER BY c.created_at DESC,c.id LIMIT 100").query(LanternComment.class).list();
        return db.sql(columns+" "+"""
            JOIN plaza_post p ON p.id=c.post_id
            JOIN app_user author ON author.id=p.user_id AND author.status='ACTIVE'
            WHERE p.id=:post AND p.kind='LAMP' AND p.is_public AND p.state='PUBLISHED'
              AND p.published_at>NOW(6)-INTERVAL 24 HOUR AND NOT c.hidden AND u.status='ACTIVE'
            ORDER BY c.created_at DESC,c.id LIMIT 50
            """).param("post",post.toString()).query(LanternComment.class).list();
    }

    public void comment(UUID user,UUID post,String input) {
        active(user);
        if (!privacy(user).interactionAllowed()) throw ApiException.conflict("INTERACTION_OFF","请先开启广场互动权限");
        String body=ProjectWorkflow.required(input,300,"评论");
        checkCommunityText(body);
        if (db.sql("""
            INSERT INTO lantern_comment(id,post_id,user_id,body)
            SELECT :id,p.id,:user,:body FROM plaza_post p JOIN app_user u ON u.id=p.user_id AND u.status='ACTIVE'
            WHERE p.id=:post AND p.kind='LAMP' AND p.is_public AND p.state='PUBLISHED'
              AND p.published_at>NOW(6)-INTERVAL 24 HOUR
            """).param("id",UUID.randomUUID().toString()).param("post",post.toString())
            .param("user",user.toString()).param("body",body).update()!=1) throw ApiException.missing();
    }

    @Transactional
    public void hideComment(UUID actor,UUID id) {
        if (db.sql("UPDATE lantern_comment SET hidden=TRUE WHERE id=:id AND NOT hidden")
            .param("id",id.toString()).update()!=1) throw ApiException.missing();
        audit.audit(actor,"LANTERN_COMMENT_HIDDEN",id.toString(),"HIDDEN");
    }

    private static void checkCommunityText(String... inputs) {
        for(String input:inputs) {
            String normalized=java.text.Normalizer.normalize(input,java.text.Normalizer.Form.NFKC)
                .toLowerCase(java.util.Locale.ROOT).replaceAll("[\\p{P}\\p{Z}\\p{C}\\s]+","");
            if(List.of("傻逼","煞笔","傻比","操你妈","他妈的","去死","fuck","bitch","killyourself").stream().anyMatch(normalized::contains))
                throw ApiException.invalid("CONTENT_REJECTED","内容含有辱骂或攻击性词语，请修改后再发布");
        }
    }

    @Transactional
    public void react(UUID user,UUID post) {
        active(user);
        if (!privacy(user).interactionAllowed()) throw ApiException.conflict("INTERACTION_OFF","请先开启广场互动权限");
        int found=db.sql("""
            INSERT INTO plaza_reaction(post_id,user_id)
            SELECT p.id,:user FROM plaza_post p JOIN app_user u ON u.id=p.user_id
            WHERE p.id=:id AND p.is_public AND p.state='PUBLISHED' AND u.status='ACTIVE'
              AND (p.kind='WISH' OR p.published_at>NOW(6)-INTERVAL 24 HOUR)
            ON DUPLICATE KEY UPDATE plaza_reaction.user_id=plaza_reaction.user_id
            """).param("user",user.toString()).param("id",post.toString()).update();
        if (found==0 && db.sql("SELECT COUNT(*) FROM plaza_reaction WHERE post_id=:id AND user_id=:user")
            .param("id",post.toString()).param("user",user.toString()).query(Long.class).single()==0) throw ApiException.missing();
    }

    @Transactional
    public void moderate(UUID actor,UUID post,ProjectWorkflow.Review input) {
        boolean hide="HIDE".equals(input.decision());
        boolean approve=!hide && ProjectWorkflow.approval(input);
        String state=hide?"HIDDEN":approve?"PUBLISHED":"REJECTED";
        String expected=hide?"PUBLISHED":"SUBMITTED";
        int changed=db.sql("""
            UPDATE plaza_post SET state=:state,published_at=IF(:approve,NOW(6),published_at)
            WHERE id=:id AND is_public AND state=:expected
            """).param("state",state).param("approve",approve).param("id",post.toString()).param("expected",expected).update();
        if (changed!=1) throw ApiException.conflict("POST_STATE_INVALID","该内容已处理或不可下架");
        audit.audit(actor,"CONTENT_MODERATED",post.toString(),state);
    }

    @Transactional
    public void report(UUID user,ReportInput input) {
        active(user);
        if (input.kind()==null || !List.of("REPORT","QUESTION","COMPLAINT").contains(input.kind())) {
            throw ApiException.invalid("TICKET_KIND_INVALID","请选择举报、咨询或投诉");
        }
        String project=input.projectId()==null?null:input.projectId().toString();
        if (project!=null) db.sql("SELECT id FROM project WHERE id=:id AND published_revision IS NOT NULL")
            .param("id",project).query(String.class).optional().orElseThrow(ApiException::missing);
        String post=input.postId()==null?null:input.postId().toString();
        if (post!=null) db.sql("SELECT id FROM plaza_post WHERE id=:id AND is_public AND state='PUBLISHED'")
            .param("id",post).query(String.class).optional().orElseThrow(ApiException::missing);
        db.sql("""
            INSERT INTO support_ticket(requester_id,project_id,post_id,case_kind,state,body)
            VALUES(:user,:project,:post,:kind,'OPEN',:body)
            """).param("user",user.toString()).param("project",project).param("post",post).param("kind",input.kind())
            .param("body",ProjectWorkflow.required(input.body(),1000,"工单说明")).update();
    }

    public List<Report> reports(UUID user) {
        if (user==null) return db.sql(REPORTS+" ORDER BY (state='OPEN') DESC,created_at DESC,id LIMIT 100").query(Report.class).list();
        return db.sql(REPORTS+" WHERE requester_id=:id ORDER BY created_at DESC,id LIMIT 50")
            .param("id",user.toString()).query(Report.class).list();
    }

    @Transactional
    public void resolve(UUID actor,UUID id,Resolve input) {
        if (!("INVESTIGATING".equals(input.state()) || "RESOLVED".equals(input.state()))) {
            throw ApiException.invalid("TICKET_STATE_INVALID","请选择处理中或已解决");
        }
        String resolution="RESOLVED".equals(input.state())?ProjectWorkflow.required(input.resolution(),1000,"处理结果")
            :ProjectWorkflow.optional(input.resolution(),1000);
        int changed=db.sql("""
            UPDATE support_ticket SET state=:state,resolution=:resolution
            WHERE id=:id AND (state='OPEN' OR (state='INVESTIGATING' AND :state='RESOLVED'))
            """).param("state",input.state()).param("resolution",resolution).param("id",id.toString()).update();
        if (changed!=1) throw ApiException.conflict("TICKET_STATE_INVALID","工单已处理或不存在");
        audit.audit(actor,"SUPPORT_UPDATED",id.toString(),input.state());
    }

    @Transactional
    public void requestTicket(UUID user,UUID id) {
        active(user);
        db.sql("""
            SELECT d.id FROM donation d JOIN donation_memory m ON m.donation_id=d.id
            WHERE d.id=:id AND m.user_id=:user AND d.paid_fen>d.refunded_fen FOR UPDATE OF d
            """).param("id",id.toString()).param("user",user.toString())
            .query(String.class).optional().orElseThrow(ApiException::missing);
        db.sql("INSERT INTO donation_ticket(donation_id) VALUES(:id) ON DUPLICATE KEY UPDATE donation_id=donation_id")
            .param("id",id.toString()).update();
    }

    public List<Ticket> tickets(UUID user) {
        if (user==null) return db.sql(TICKETS+" ORDER BY (t.state='REQUESTED') DESC,t.requested_at DESC LIMIT 100")
            .query(Ticket.class).list();
        return db.sql(TICKETS+" WHERE d.user_id=:id ORDER BY t.requested_at DESC LIMIT 50")
            .param("id",user.toString()).query(Ticket.class).list();
    }

    @Transactional
    public void issueTicket(UUID actor,UUID id,boolean issue) {
        DonationTarget donation=lockDonation(id);
        if (issue && donation.paidFen()<=donation.refundedFen()) {
            throw ApiException.conflict("TICKET_AMOUNT_INVALID","捐赠已全额退款");
        }
        String state=issue?"ISSUED":"VOID";
        int changed=db.sql("""
            UPDATE donation_ticket SET state=:state,issued_at=IF(:issue,NOW(6),issued_at)
            WHERE donation_id=:id AND (state='REQUESTED' OR (state='ISSUED' AND :issue=FALSE))
            """).param("state",state).param("issue",issue).param("id",id.toString()).update();
        if (changed!=1) throw ApiException.conflict("TICKET_STATE_INVALID","票据已处理或不存在");
        audit.audit(actor,"TICKET_UPDATED",id.toString(),state);
    }

    @Transactional
    public void refund(UUID actor,UUID id,UUID key,String amount) {
        DonationTarget payment=lockDonation(id);
        channel.refund(UUID.fromString(payment.sourceHandoffId()),key,amount);
        audit.audit(actor,"REFUND_REQUESTED",id.toString(),"QUEUED");
    }

    public List<Ledger> ledger() {
        return db.sql(LEDGER+" ORDER BY d.paid_at DESC,d.id LIMIT 200").query(Ledger.class).list();
    }

    public Reconciliation reconcile() {
        return db.sql("""
            SELECT (SELECT COUNT(*) FROM donation) payments,(SELECT COUNT(*) FROM donation_refund) refunds,
                   (SELECT COALESCE(SUM(paid_fen-refunded_fen),0) FROM donation) donation_net_fen,
                   (SELECT COALESCE(SUM(delta_fen),0) FROM finance_entry) ledger_net_fen,
                   (SELECT COUNT(*) FROM donation d WHERE d.paid_fen-d.refunded_fen<>
                      (SELECT COALESCE(SUM(e.delta_fen),0) FROM finance_entry e WHERE e.donation_id=d.id)) differences
            """).query(Reconciliation.class).single();
    }

    public List<Donor> donors(UUID org,UUID project) {
        return db.sql("""
            SELECT CONCAT('捐赠者 · ',UPPER(RIGHT(d.id,6))) reference,d.paid_fen-d.refunded_fen amount_fen,d.paid_at
            FROM donation d JOIN channel_project c ON c.id=d.channel_project_id JOIN project p ON p.id=c.project_id
            WHERE p.id=:project AND p.org_id=:org AND d.paid_fen>d.refunded_fen
            ORDER BY d.paid_at DESC,d.id LIMIT 100
            """).param("project",project.toString()).param("org",org.toString()).query(Donor.class).list();
    }

    public List<FeedingHistory> feeding(UUID user) {
        return db.sql("""
            SELECT e.id,e.point_delta points,e.occurred_at FROM feeding_event e JOIN pig p ON p.id=e.pig_id
            WHERE p.user_id=:id ORDER BY e.occurred_at DESC,e.id LIMIT 50
            """).param("id",user.toString()).query(FeedingHistory.class).list();
    }

    public List<User> users() {
        return db.sql("""
            SELECT u.id,a.account_name,u.nickname,u.age_band,u.status,p.growth_points points,pr.plaza_visible
            FROM app_user u JOIN pig p ON p.user_id=u.id JOIN user_privacy pr ON pr.user_id=u.id
            LEFT JOIN local_account a ON a.user_id=u.id
            ORDER BY u.created_at DESC,u.id LIMIT 100
            """).query(User.class).list();
    }

    @Transactional
    public void setUserStatus(UUID actor,UUID user,String status) {
        if (!("ACTIVE".equals(status) || "RESTRICTED".equals(status))) {
            throw ApiException.invalid("USER_STATE_INVALID","请选择冻结或解除冻结");
        }
        int changed=db.sql("UPDATE app_user SET status=:status WHERE id=:id AND status<>'CLOSED'")
            .param("id",user.toString()).param("status",status).update();
        if (changed==0) throw ApiException.missing();
        if ("RESTRICTED".equals(status)) leave(user);
        audit.audit(actor,"USER_STATUS_UPDATED",user.toString(),status);
    }

    public List<Audit> auditLogs() {
        return db.sql("""
            SELECT id,actor_ref,action_code,target_ref,after_safe->>'$.status' state,recorded_at
            FROM audit_log ORDER BY recorded_at DESC,id LIMIT 150
            """).query(Audit.class).list();
    }

    @Transactional
    public void setGrowth(UUID actor,GrowthInput input) {
        Integer points=input.pointsPerFeed();
        if (points==null || points<1 || points>100) throw ApiException.invalid("POINTS_INVALID","每份饲料须为 1 至 100 点");
        int version=db.sql("SELECT version FROM growth_rule ORDER BY version DESC LIMIT 1 FOR UPDATE").query(Integer.class).single();
        db.sql("INSERT INTO growth_rule(version,points_per_feed,effective_at) VALUES(:version,:points,NOW(6))")
            .param("version",version+1).param("points",points).update();
        audit.audit(actor,"GROWTH_RULE_UPDATED",Integer.toString(version+1),"ACTIVE");
    }

    private DonationTarget lockDonation(UUID id) {
        return db.sql("SELECT source_handoff_id,paid_fen,refunded_fen FROM donation WHERE id=:id FOR UPDATE")
            .param("id",id.toString()).query(DonationTarget.class).optional().orElseThrow(ApiException::missing);
    }

    private void active(UUID user) {
        db.sql("SELECT id FROM app_user WHERE id=:id AND status='ACTIVE' FOR SHARE")
            .param("id",user.toString()).query(String.class).optional().orElseThrow(ApiException::missing);
    }
}
