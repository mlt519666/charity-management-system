package cn.charity.home;

import cn.charity.platform.ApiException;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Map;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class HomeService {
    private final JdbcClient db;

    public HomeService(JdbcClient db) { this.db = db; }

    public record Pig(UUID id, int points, int balance) {}
    public record Wardrobe(List<String> owned, String worn, int available, List<String> catalog) {}
    public record OutfitInput(String action, String outfit) {}
    private static final List<String> OUTFITS=List.of(
        "cape-mint","cape-plum","cape-peach","coat-mint","coat-plum","coat-peach");

    public Wardrobe wardrobe(UUID user) { return wardrobeFor(pig(user)); }

    private Wardrobe wardrobeFor(Pig pig) {
        String id=pig.id().toString();
        var owned=db.sql("SELECT outfit FROM pig_outfit WHERE pig_id=:id ORDER BY redeemed_at,outfit")
            .param("id",id).query(String.class).list();
        String worn=db.sql("SELECT COALESCE(worn_outfit,'') FROM pig WHERE id=:id")
            .param("id",id).query(String.class).single();
        return new Wardrobe(owned,worn,Math.max(0,pig.points()/100-owned.size()),OUTFITS);
    }

    @Transactional
    public Wardrobe outfit(UUID user, OutfitInput input) {
        Pig pig=lockPig(user);
        Wardrobe current=wardrobeFor(pig);
        String outfit=input.outfit()==null?"":input.outfit();
        if ("REDEEM".equals(input.action())) {
            if (!OUTFITS.contains(outfit)) throw ApiException.invalid("OUTFIT_UNKNOWN","没有这套服装");
            if (!current.owned().contains(outfit)) {
                if (current.available()==0) throw ApiException.conflict("OUTFIT_POINTS","每累计 100 点成长值可兑换一套服装");
                db.sql("INSERT INTO pig_outfit(pig_id,outfit) VALUES(:id,:outfit)")
                    .param("id",pig.id().toString()).param("outfit",outfit).update();
            }
        } else if (!"WEAR".equals(input.action())) {
            throw ApiException.invalid("OUTFIT_ACTION","请选择兑换或换穿");
        } else if (!outfit.isEmpty() && !current.owned().contains(outfit)) {
            throw ApiException.conflict("OUTFIT_LOCKED","请先兑换这套服装");
        }
        db.sql("UPDATE pig SET worn_outfit=NULLIF(:outfit,'') WHERE id=:id")
            .param("id",pig.id().toString()).param("outfit",outfit).update();
        return wardrobeFor(pig);
    }

    public Pig pig(UUID user) {
        return db.sql("SELECT id,growth_points points,feed_balance balance FROM pig WHERE user_id=:user")
            .param("user",user.toString()).query(Pig.class).optional().orElseThrow(ApiException::missing);
    }

    @Transactional
    public Map<String, Object> grant(UUID user) {
        Pig pig = lockPig(user);
        String id = pig.id().toString();
        LocalDate day = LocalDate.now(ZoneId.of("Asia/Shanghai"));
        boolean granted = db.sql("SELECT EXISTS (SELECT 1 FROM feed_grant WHERE pig_id=:pig AND business_date=:day)")
            .param("pig",id).param("day",day).query(Boolean.class).single();
        if (granted) return Map.of("awarded",false,"pig",pig);
        db.sql("""
            INSERT INTO feed_grant (pig_id,business_date,rule_version) VALUES (:pig,:day,:rule)
            """).param("pig",id).param("day",day).param("rule",currentRule().version()).update();
        db.sql("UPDATE pig SET feed_balance=feed_balance+1 WHERE id=:pig").param("pig",id).update();
        return Map.of("awarded",true,"pig",new Pig(pig.id(),pig.points(),pig.balance()+1));
    }

    public record Feeding(UUID id, int points, int balance) {}

    @Transactional
    public Feeding feed(UUID user, UUID key) {
        Pig pig = lockPig(user);
        String pigId = pig.id().toString();
        var previous = db.sql("""
            SELECT id,points_after points,balance_after balance FROM feeding_event
            WHERE pig_id=:pig AND event_key=:key
            """).param("pig",pigId).param("key",key.toString()).query(Feeding.class).optional();
        if (previous.isPresent()) return previous.get();
        if (pig.balance() < 1) {
            throw ApiException.conflict("FEED_EMPTY","饲料不足，请先完成免费互动");
        }
        Rule rule = currentRule();
        Feeding result = new Feeding(UUID.randomUUID(),Math.addExact(pig.points(),rule.pointsPerFeed()),pig.balance()-1);
        db.sql("UPDATE pig SET growth_points=:points,feed_balance=:balance WHERE id=:pig")
            .param("points",result.points()).param("balance",result.balance()).param("pig",pigId).update();
        db.sql("""
            INSERT INTO feeding_event(id,pig_id,event_key,point_delta,rule_version,balance_after,points_after)
            VALUES(:id,:pig,:key,:delta,:rule,:balance,:points)
            """).param("id",result.id().toString()).param("pig",pigId).param("key",key.toString())
            .param("delta",rule.pointsPerFeed()).param("rule",rule.version())
            .param("balance",result.balance()).param("points",result.points()).update();
        return result;
    }

    public record Rule(int version, int pointsPerFeed) {}

    public Rule currentRule() {
        return db.sql("""
            SELECT version,points_per_feed FROM growth_rule WHERE effective_at<=NOW(6)
            ORDER BY effective_at DESC LIMIT 1
            """).query(Rule.class).single();
    }

    private Pig lockPig(UUID user) {
        return db.sql("""
            SELECT p.id,p.growth_points points,p.feed_balance balance
            FROM pig p JOIN app_user u ON u.id=p.user_id
            WHERE p.user_id=:user AND u.status='ACTIVE' FOR UPDATE
            """).param("user",user.toString()).query(Pig.class).optional().orElseThrow(ApiException::missing);
    }
}
