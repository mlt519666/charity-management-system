package cn.charity.identity;

import cn.charity.platform.ApiException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import java.util.Map;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class LocalSessions {
    public static final UUID ORG_ID = UUID.fromString("20000000-0000-4000-8000-000000000001");
    public static final UUID ORG_STAFF = UUID.fromString("40000000-0000-4000-8000-000000000001");
    public static final UUID ADMIN_STAFF = UUID.fromString("40000000-0000-4000-8000-000000000002");
    private final JdbcClient db;
    public LocalSessions(JdbcClient db) { this.db=db; }

    public record Access(UUID actorId, String role, Set<String> capabilities) {}
    public record Staff(String id, String name, String role) {}

    private static final Map<String,Set<String>> CAPABILITIES=Map.of(
        "SYSTEM_ADMIN",Set.of("OVERVIEW","PROJECT","PROJECT_WRITE","FINANCE","FINANCE_WRITE","COMMUNITY","SETTINGS","AUDIT","ACCESS","EXPORT"),
        "REVIEWER",Set.of("OVERVIEW","PROJECT","PROJECT_WRITE","COMMUNITY"),
        "FINANCE",Set.of("OVERVIEW","FINANCE","FINANCE_WRITE","EXPORT"),
        "AUDITOR",Set.of("OVERVIEW","PROJECT","FINANCE","AUDIT")
    );

    public Map<String, String> enter(String role, HttpServletRequest request) {
        HttpSession session = request.getSession();
        request.changeSessionId();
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

    public void user(HttpServletRequest request,UUID user) {
        HttpSession session=request.getSession();
        request.changeSessionId();
        session.setAttribute("demo-user",user);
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
        if (staff.equals(ADMIN_STAFF) || !List.of("AUDITOR","FINANCE","REVIEWER").contains(role==null?"":role)) {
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
        HttpSession session = request.getSession(false);
        if (session == null) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "AUTH_REQUIRED", "请先进入本地演示");
        }
        Object actor = session.getAttribute("demo-" + role);
        if (!(actor instanceof UUID id)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "ROLE_REQUIRED", "当前演示身份无权访问");
        }
        return id;
    }
}
