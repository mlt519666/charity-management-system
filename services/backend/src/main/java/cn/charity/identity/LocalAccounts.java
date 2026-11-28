package cn.charity.identity;

import cn.charity.platform.ApiException;
import cn.charity.project.ProjectWorkflow;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.HexFormat;
import java.util.Locale;
import java.util.UUID;
import java.time.LocalDate;
import java.time.ZoneOffset;
import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class LocalAccounts {
    private static final SecureRandom RANDOM = new SecureRandom();
    private static final byte[] EMPTY_SALT = new byte[16];
    private final JdbcClient db;
    public LocalAccounts(JdbcClient db) { this.db=db; }

    public record Credentials(String account, String password, String identity) {}
    public record Recovery(String account, String code, String password) {}
    public record Registration(String account, String password, String nickname, String ageBand, boolean accepted,
                               String identity,String organization,String creditCode,String evidenceRef,LocalDate validTo,String staffCode) {}
    record Stored(String userId, byte[] passwordSalt, byte[] passwordHash, String status, long sessionVersion) {}
    public record Login(UUID userId, long sessionVersion) {}

    @Transactional
    public UUID register(Registration input) {
        if (!input.accepted()) throw ApiException.invalid("AGREEMENT_REQUIRED","请确认本地演示使用说明");
        String name=account(input.account());
        String identity=identity(input.identity());
        if ("org".equals(identity) && db.sql("SELECT EXISTS(SELECT 1 FROM local_account WHERE account_name=:name)")
            .param("name",name).query(Boolean.class).single()) {
            UUID account=login(new Credentials(name,input.password(),identity)).userId();
            resubmit(account,input);
            return account;
        }
        String nickname=ProjectWorkflow.required(input.nickname(),40,"昵称");
        String age=input.ageBand();
        if (!("ADULT".equals(age) || "TEEN".equals(age) || "U14".equals(age))) {
            throw ApiException.invalid("AGE_BAND_REQUIRED","请选择年龄段");
        }
        byte[] salt=new byte[16];
        RANDOM.nextBytes(salt);
        byte[] hashed=hash(input.password(),salt);
        UUID user=UUID.randomUUID();
        String id=user.toString();
        db.sql("INSERT INTO app_user(id,nickname,age_band) VALUES(:id,:nickname,:age)")
            .param("id",id).param("nickname",nickname).param("age",age).update();
        try {
            db.sql("INSERT INTO local_account(user_id,account_name,password_salt,password_hash) VALUES(:id,:name,:salt,:hash)")
                .param("id",id).param("name",name).param("salt",salt).param("hash",hashed).update();
        } catch (DuplicateKeyException duplicate) {
            throw ApiException.conflict("ACCOUNT_EXISTS","该演示账号名已使用");
        }
        db.sql("INSERT INTO user_privacy(user_id) VALUES(:id)").param("id",id).update();
        db.sql("INSERT INTO pig(user_id) VALUES(:id)").param("id",id).update();
        db.sql("""
            INSERT INTO pig_number(user_id,registered_on)
            SELECT id,DATE(created_at + INTERVAL 8 HOUR) FROM app_user WHERE id=:id
            """).param("id",id).update();
        if (!identity.equals("user")) enroll(user,identity,input);
        return user;
    }

    private void enroll(UUID user,String identity,Registration input) {
        String staff=UUID.randomUUID().toString();
        db.sql("INSERT INTO staff_identity(id,issuer,subject) VALUES(:id,'local-account',:name)")
            .param("id",staff).param("name",account(input.account())).update();
        db.sql("INSERT INTO local_staff_login VALUES(:user,:staff)").param("user",user.toString()).param("staff",staff).update();
        if ("admin".equals(identity)) {
            String code=ProjectWorkflow.required(input.staffCode(),128,"工号登记码");
            byte[] digest=recoveryHash(code);
            String role=db.sql("""
                SELECT role_code FROM local_staff_enrollment
                WHERE code_hash=:code AND claimed_by IS NULL AND expires_at>NOW(6) FOR UPDATE
                """).param("code",digest).query(String.class).optional()
                .orElseThrow(()->ApiException.invalid("STAFF_CODE_INVALID","登记码无效、已使用或已过期，请向部署管理员领取本站的新登记码"));
            db.sql("UPDATE local_staff_enrollment SET claimed_by=:staff WHERE code_hash=:code")
                .param("staff",staff).param("code",digest).update();
            db.sql("INSERT INTO platform_role_assignment(staff_id,role_code) VALUES(:staff,:role)")
                .param("staff",staff).param("role",role).update();
            return;
        }
        String name=ProjectWorkflow.required(input.organization(),150,"机构名称");
        String credit=ProjectWorkflow.required(input.creditCode(),18,"统一社会信用代码").toUpperCase(Locale.ROOT);
        if (!credit.matches("[0-9A-Z]{18}")) throw ApiException.invalid("CREDIT_INVALID","请填写 18 位统一社会信用代码");
        String evidence=evidence(input);
        String org=UUID.randomUUID().toString();
        try {
            db.sql("INSERT INTO organization(id,name,credit_code,status) VALUES(:id,:name,:credit,'SUBMITTED')")
                .param("id",org).param("name",name).param("credit",credit).update();
        } catch(DuplicateKeyException duplicate) {
            throw ApiException.conflict("ORGANIZATION_EXISTS","该机构已登记或已有待审申请");
        }
        db.sql("INSERT INTO org_member(org_id,staff_id,status) VALUES(:org,:staff,'INVITED')")
            .param("org",org).param("staff",staff).update();
        db.sql("""
            INSERT INTO org_qualification(org_id,qual_type,revision,status,valid_to,evidence_ref)
            VALUES(:org,'FUNDRAISING',1,'SUBMITTED',:valid,:evidence)
            """).param("org",org).param("valid",input.validTo()).param("evidence",evidence).update();
    }

    private String evidence(Registration input) {
        if (input.validTo()==null || input.validTo().isBefore(LocalDate.now(ZoneOffset.UTC)))
            throw ApiException.invalid("QUALIFICATION_DATE_INVALID","请填写有效的资质到期日期");
        return ProjectWorkflow.required(input.evidenceRef(),500,"资质材料编号");
    }

    private void resubmit(UUID account,Registration input) {
        String evidence=evidence(input);
        String org=db.sql("""
            SELECT o.id FROM organization o JOIN org_member m ON m.org_id=o.id AND m.status='INVITED'
            JOIN local_staff_login l ON l.staff_id=m.staff_id
            WHERE l.user_id=:id AND o.status='CORRECTION' AND o.credit_code=:credit FOR UPDATE OF o
            """).param("id",account.toString()).param("credit",input.creditCode()).query(String.class).optional()
            .orElseThrow(()->ApiException.conflict("ORGANIZATION_EXISTS","该账号已登记，或资质申请仍在审核中"));
        int revision=db.sql("SELECT MAX(revision)+1 FROM org_qualification WHERE org_id=:id AND qual_type='FUNDRAISING'")
            .param("id",org).query(Integer.class).single();
        db.sql("""
            INSERT INTO org_qualification(org_id,qual_type,revision,status,valid_to,evidence_ref)
            VALUES(:org,'FUNDRAISING',:revision,'SUBMITTED',:valid,:evidence)
            """).param("org",org).param("revision",revision).param("valid",input.validTo()).param("evidence",evidence).update();
        db.sql("UPDATE organization SET status='SUBMITTED',name=:name WHERE id=:id")
            .param("id",org).param("name",ProjectWorkflow.required(input.organization(),150,"机构名称")).update();
    }

    public static String identity(String supplied) {
        String role=supplied==null?"user":supplied;
        if (!java.util.Set.of("user","org","admin").contains(role)) throw ApiException.invalid("IDENTITY_INVALID","请选择登录身份");
        return role;
    }

    public UUID actor(UUID user,String identity) {
        if ("user".equals(identity)) {
            if (db.sql("SELECT EXISTS(SELECT 1 FROM local_staff_login WHERE user_id=:id)")
                .param("id",user.toString()).query(Boolean.class).single())
                throw new ApiException(HttpStatus.FORBIDDEN,"ROLE_REQUIRED","请选择账号对应的身份");
            return user;
        }
        String association="org".equals(identity)
            ? "JOIN org_member m ON m.staff_id=s.id AND m.status='ACTIVE' JOIN organization o ON o.id=m.org_id AND o.status='VERIFIED'"
            : "JOIN platform_role_assignment r ON r.staff_id=s.id";
        return db.sql("SELECT s.id FROM local_staff_login l JOIN staff_identity s ON s.id=l.staff_id "
            +association+" WHERE l.user_id=:id AND s.status='ACTIVE'")
            .param("id",user.toString()).query(UUID.class).optional().orElseThrow(()->
                new ApiException(HttpStatus.FORBIDDEN,"ROLE_PENDING","org".equals(identity)
                    ? "请核对登录身份，机构账号须在资质通过后才能使用"
                    : "该账号没有可用的平台岗位，请核对登录身份或联系系统管理员"));
    }

    public Login login(Credentials input) {
        var match=db.sql("""
            SELECT a.user_id,a.password_salt,a.password_hash,u.status,a.session_version
            FROM local_account a JOIN app_user u ON u.id=a.user_id WHERE a.account_name=:name
            """).param("name",account(input.account())).query(Stored.class).optional();
        byte[] attempted=hash(input.password(),match.map(Stored::passwordSalt).orElse(EMPTY_SALT));
        if (match.isEmpty() || !MessageDigest.isEqual(attempted,match.get().passwordHash())
            || !"ACTIVE".equals(match.get().status())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,"LOGIN_INVALID","演示账号或密码错误，或账号不可用");
        }
        return new Login(UUID.fromString(match.get().userId()),match.get().sessionVersion());
    }

    public String recoveryCode(UUID user) {
        byte[] random=new byte[24];
        RANDOM.nextBytes(random);
        String code=HexFormat.of().formatHex(random);
        if (db.sql("UPDATE local_account SET recovery_hash=:hash,recovery_expires_at=NOW(6)+INTERVAL 24 HOUR WHERE user_id=:id")
            .param("hash",recoveryHash(code)).param("id",user.toString()).update()!=1) {
            throw ApiException.invalid("RECOVERY_UNAVAILABLE","请使用自己注册的账号生成恢复码");
        }
        return code;
    }

    public void recover(Recovery input) {
        String name=account(input.account());
        String code=input.code();
        if (code==null || !code.matches("[a-f0-9]{48}")) {
            throw ApiException.invalid("RECOVERY_INVALID","账号或恢复码无效");
        }
        byte[] salt=new byte[16];
        RANDOM.nextBytes(salt);
        if (db.sql("""
            UPDATE local_account a JOIN app_user u ON u.id=a.user_id
            SET a.password_salt=:salt,a.password_hash=:hash,a.recovery_hash=NULL,a.recovery_expires_at=NULL,
                a.session_version=a.session_version+1
            WHERE a.account_name=:name AND a.recovery_hash=:code AND u.status='ACTIVE'
                AND (a.recovery_expires_at IS NULL OR a.recovery_expires_at>NOW(6))
            """).param("salt",salt).param("hash",hash(input.password(),salt)).param("name",name)
            .param("code",recoveryHash(code)).update()!=1) {
            throw ApiException.invalid("RECOVERY_INVALID","账号或恢复码无效");
        }
    }

    private static byte[] recoveryHash(String code) {
        try {
            return MessageDigest.getInstance("SHA-256").digest(code.getBytes(java.nio.charset.StandardCharsets.UTF_8));
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Recovery hash unavailable",error);
        }
    }

    private String account(String value) {
        String name=value==null?"":value.strip().toLowerCase(Locale.ROOT);
        if (!name.matches("[a-z0-9][a-z0-9_.-]{2,39}")) {
            throw ApiException.invalid("ACCOUNT_INVALID","账号名须为 3 至 40 个英数字，可包含点、横线或下划线");
        }
        return name;
    }

    private byte[] hash(String password,byte[] salt) {
        if (password==null || password.length()<8 || password.length()>128) {
            throw ApiException.invalid("PASSWORD_INVALID","密码须为 8 至 128 个字符");
        }
        char[] chars=password.toCharArray();
        PBEKeySpec key=new PBEKeySpec(chars,salt,600_000,256);
        try {
            return SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(key).getEncoded();
        } catch (GeneralSecurityException error) {
            throw new IllegalStateException("Password hash unavailable",error);
        } finally {
            key.clearPassword();
            Arrays.fill(chars,'\0');
        }
    }
}
