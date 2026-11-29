package cn.charity.identity;

import cn.charity.platform.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.servlet.http.HttpServletResponse;
import java.time.Duration;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.util.WebUtils;

@Service
@Profile("local & !prod")
public class LocalSessions {
    public static final UUID ORG_ID = UUID.fromString("20000000-0000-4000-8000-000000000001");
    public static final UUID ORG_STAFF = UUID.fromString("40000000-0000-4000-8000-000000000001");
    public static final UUID ADMIN_STAFF = UUID.fromString("40000000-0000-4000-8000-000000000002");
    private final JdbcClient db;
    private final boolean demoEnabled;
    private static final String DEVICE_COOKIE="link_remember";
    private static final Duration DEVICE_LIFETIME=Duration.ofDays(14);
    private static final SecureRandom RANDOM=new SecureRandom();
    public LocalSessions(JdbcClient db,@Value("${charity.demo.enabled:true}") boolean demoEnabled) {
        this.db=db;
        this.demoEnabled=demoEnabled;
    }

    public record Access(UUID actorId, String role, Set<String> capabilities) {}
    public record Staff(String id, String name, String role) {}

    private static final Map<String,Set<String>> CAPABILITIES=Map.of(
        "SYSTEM_ADMIN",Set.of("OVERVIEW","PROJECT","PROJECT_WRITE","FINANCE","FINANCE_WRITE","COMMUNITY","SETTINGS","AUDIT","ACCESS","EXPORT","REGISTRY"),
        "ORG_REGISTRAR",Set.of("REGISTRY"),
        "REVIEWER",Set.of("OVERVIEW","PROJECT","PROJECT_WRITE","COMMUNITY"),
        "FINANCE",Set.of("OVERVIEW","FINANCE","FINANCE_WRITE","EXPORT"),
        "AUDITOR",Set.of("OVERVIEW","PROJECT","FINANCE","AUDIT")
    );

    public Map<String, String> enter(String role,HttpServletRequest request,HttpServletResponse response) {
        if (!demoEnabled) throw ApiException.missing();
        revokeDevice(request,response);
        HttpSession session = request.getSession();
        request.changeSessionId();
        session.removeAttribute("account-user");
        for (String identity : List.of("user","org","admin")) session.removeAttribute("demo-"+identity);
        switch (role == null ? "" : role) {
            case "user", "other-user" -> session.setAttribute("demo-user", UUID.fromString(
                role.equals("user") ? "10000000-0000-4000-8000-000000000001"
                    : "10000000-0000-4000-8000-000000000002"));
            case "org" -> session.setAttribute("demo-org", ORG_STAFF);
            case "admin" -> session.setAttribute("demo-admin", ADMIN_STAFF);
            case "reviewer" -> session.setAttribute("demo-admin",UUID.fromString("40000000-0000-4000-8000-000000000003"));
            case "finance" -> session.setAttribute("demo-admin",UUID.fromString("40000000-0000-4000-8000-000000000004"));
            case "auditor" -> session.setAttribute("demo-admin",UUID.fromString("40000000-0000-4000-8000-000000000005"));
            default -> throw ApiException.invalid("DEMO_ROLE_INVALID", "未知演示身份");
        }
        return Map.of("role", role);
    }

    public void signIn(HttpServletRequest request,UUID user,UUID actor,String role,long version) {
        var previous=request.getSession(false);
        if(previous!=null) previous.invalidate();
        HttpSession session=request.getSession();
        session.setAttribute("demo-"+role,actor);
        session.setAttribute("account-user",user);
        session.setAttribute("account-version",version);
    }

    public void remember(HttpServletRequest request,HttpServletResponse response,UUID user,String role,long version,boolean optedIn) {
        revokeDevice(request,response);
        if(!optedIn)return;
        byte[] random=new byte[32];
        RANDOM.nextBytes(random);
        String token=Base64.getUrlEncoder().withoutPadding().encodeToString(random);
        db.sql("DELETE FROM remembered_device WHERE expires_at<=NOW(6)").update();
        db.sql("""
            INSERT INTO remembered_device(token_hash,user_id,role_code,session_version,expires_at)
            VALUES(:hash,:user,:role,:version,NOW(6)+INTERVAL 14 DAY)
            """).param("hash",digest(token)).param("user",user.toString()).param("role",role).param("version",version).update();
        deviceCookie(response,token,DEVICE_LIFETIME);
    }

    public void signOut(HttpServletRequest request,HttpServletResponse response) {
        revokeDevice(request,response);
        var session=request.getSession(false);
        if(session!=null)session.invalidate();
    }

    private void revokeDevice(HttpServletRequest request,HttpServletResponse response) {
        String token=deviceToken(request);
        if(token==null)return;
        db.sql("DELETE FROM remembered_device WHERE token_hash=:hash").param("hash",digest(token)).update();
        deviceCookie(response,"",Duration.ZERO);
    }

    private static String deviceToken(HttpServletRequest request) {
        var cookie=WebUtils.getCookie(request,DEVICE_COOKIE);
        return cookie!=null && cookie.getValue().matches("[A-Za-z0-9_-]{43}")?cookie.getValue():null;
    }

    private static byte[] digest(String token) {
        try { return MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.US_ASCII)); }
        catch(NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }

    private static void deviceCookie(HttpServletResponse response,String value,Duration age) {
        response.addHeader(HttpHeaders.SET_COOKIE,ResponseCookie.from(DEVICE_COOKIE,value)
            .httpOnly(true).secure(true).sameSite("Lax").path("/").maxAge(age).build().toString());
    }

    private record Device(UUID userId,String roleCode,long sessionVersion,UUID actorId) {}

    private HttpSession activeSession(HttpServletRequest request) {
        var session=request.getSession(false);
        if(session!=null && current(session)) return session;
        String token=deviceToken(request);
        if(token==null)return null;
        var device=db.sql("""
            SELECT r.user_id,r.role_code,r.session_version,IF(r.role_code='user',r.user_id,s.staff_id) actor_id
            FROM remembered_device r JOIN local_account a ON a.user_id=r.user_id AND a.session_version=r.session_version
            JOIN app_user u ON u.id=a.user_id AND u.status='ACTIVE'
            LEFT JOIN local_staff_login s ON s.user_id=a.user_id
            WHERE r.token_hash=:hash AND r.expires_at>NOW(6)
            """).param("hash",digest(token)).query(Device.class).optional();
        if(device.isEmpty() || device.get().actorId()==null)return null;
        var d=device.get();
        signIn(request,d.userId(),d.actorId(),d.roleCode(),d.sessionVersion());
        return request.getSession(false);
    }

    private boolean current(HttpSession session) {
        if (!(session.getAttribute("account-user") instanceof UUID account)) return demoEnabled;
        boolean valid=db.sql("""
            SELECT EXISTS(SELECT 1 FROM local_account a JOIN app_user u ON u.id=a.user_id
            WHERE a.user_id=:id AND a.session_version=:version AND u.status='ACTIVE')
            """).param("id",account.toString()).param("version",session.getAttribute("account-version"))
            .query(Boolean.class).single();
        if (!valid) session.invalidate();
        return valid;
    }

    public Map<String,Object> identity(HttpServletRequest request) {
        var session=activeSession(request);
        if(session!=null) {
            for(String role:List.of("admin","org","user")) {
                if(session.getAttribute("demo-"+role) instanceof UUID id) {
                    if ("admin".equals(role)) access(id);
                    if ("org".equals(role)) organization(request);
                    return Map.of("role",role,"demoEnabled",demoEnabled,"registered",session.getAttribute("account-user")!=null);
                }
            }
        }
        return Map.of("role","guest","demoEnabled",demoEnabled,"registered",false);
    }

    public UUID organization(HttpServletRequest request) {
        UUID actor=require(request,"org");
        return db.sql("""
            SELECT m.org_id FROM org_member m JOIN staff_identity s ON s.id=m.staff_id
            JOIN organization o ON o.id=m.org_id AND o.status='VERIFIED'
            WHERE m.staff_id=:actor AND m.status='ACTIVE' AND s.status='ACTIVE' ORDER BY m.org_id LIMIT 1
            """).param("actor",actor.toString()).query(UUID.class).optional()
            .orElseThrow(()->new ApiException(HttpStatus.FORBIDDEN,"ROLE_REQUIRED","机构账号无可用成员资格"));
    }

    public UUID account(HttpServletRequest request) {
        var session=activeSession(request);
        if(session!=null && session.getAttribute("account-user") instanceof UUID id)return id;
        throw new ApiException(HttpStatus.FORBIDDEN,"ACCOUNT_REQUIRED","请先用已注册的账号登录");
    }

    public Access access(HttpServletRequest request) {
        return access(require(request,"admin"));
    }

    public UUID requireCapability(HttpServletRequest request,String capability) {
        UUID actor=require(request,"admin");
        if (!access(actor).capabilities().contains(capability)) {
            throw new ApiException(HttpStatus.FORBIDDEN,"CAPABILITY_REQUIRED","当前岗位无权执行该操作");
        }
        return actor;
    }

    private Access access(UUID staff) {
        String role=db.sql("""
            SELECT r.role_code FROM platform_role_assignment r JOIN staff_identity s ON s.id=r.staff_id
            WHERE r.staff_id=:id AND s.status='ACTIVE'
            """).param("id",staff.toString()).query(String.class).optional()
            .orElseThrow(() -> new ApiException(HttpStatus.FORBIDDEN,"ROLE_REQUIRED","当前演示岗位已停用"));
        return new Access(staff,role,CAPABILITIES.get(role));
    }

    public List<Staff> staff() {
        return db.sql("""
            SELECT s.id,s.subject name,r.role_code role FROM platform_role_assignment r
            JOIN staff_identity s ON s.id=r.staff_id ORDER BY s.id
            """).query(Staff.class).list();
    }

    @Transactional
    public void changeRole(UUID actor,UUID staff,String role) {
        if ("SYSTEM_ADMIN".equals(access(staff).role()) || !List.of("AUDITOR","FINANCE","REVIEWER","ORG_REGISTRAR").contains(role==null?"":role)) {
            throw ApiException.invalid("ROLE_INVALID","管理员角色固定，请为其他岗位选择审核、财务或审计");
        }
        if (db.sql("UPDATE platform_role_assignment SET role_code=:role WHERE staff_id=:id")
            .param("role",role).param("id",staff.toString()).update()!=1) throw ApiException.missing();
        db.sql("""
            INSERT INTO audit_log(actor_ref,action_code,target_ref,after_safe)
            VALUES(:actor,'STAFF_ROLE_UPDATED',:id,JSON_OBJECT('status',:role))
            """).param("actor",actor.toString()).param("id",staff.toString()).param("role",role).update();
    }

    public UUID require(HttpServletRequest request, String role) {
        HttpSession session = activeSession(request);
        if (session == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTH_REQUIRED", "请先登录");
        }
        Object actor = session.getAttribute("demo-" + role);
        if (!(actor instanceof UUID id)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ROLE_REQUIRED", "当前演示身份无权访问");
        }
        return id;
    }
}
