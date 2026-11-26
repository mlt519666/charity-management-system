package cn.charity.identity;

import cn.charity.platform.ApiException;
import cn.charity.project.ProjectWorkflow;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Locale;
import java.util.UUID;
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

    public record Credentials(String account, String password) {}
    public record Registration(String account, String password, String nickname, String ageBand, boolean accepted) {}
    record Stored(String userId, byte[] passwordSalt, byte[] passwordHash, String status) {}

    @Transactional
    public UUID register(Registration input) {
        if (!input.accepted()) throw ApiException.invalid("AGREEMENT_REQUIRED","请确认本地演示使用说明");
        String name=account(input.account());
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
            db.sql("INSERT INTO local_account VALUES(:id,:name,:salt,:hash)")
                .param("id",id).param("name",name).param("salt",salt).param("hash",hashed).update();
        } catch (DuplicateKeyException duplicate) {
            throw ApiException.conflict("ACCOUNT_EXISTS","该演示账号名已使用");
        }
        db.sql("INSERT INTO user_privacy(user_id) VALUES(:id)").param("id",id).update();
        db.sql("INSERT INTO pig(user_id) VALUES(:id)").param("id",id).update();
        return user;
    }

    public UUID login(Credentials input) {
        var match=db.sql("""
            SELECT a.user_id,a.password_salt,a.password_hash,u.status
            FROM local_account a JOIN app_user u ON u.id=a.user_id WHERE a.account_name=:name
            """).param("name",account(input.account())).query(Stored.class).optional();
        byte[] attempted=hash(input.password(),match.map(Stored::passwordSalt).orElse(EMPTY_SALT));
        if (match.isEmpty() || !MessageDigest.isEqual(attempted,match.get().passwordHash())
            || !"ACTIVE".equals(match.get().status())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED,"LOGIN_INVALID","演示账号或密码错误，或账号不可用");
        }
        return UUID.fromString(match.get().userId());
    }

    private String account(String value) {
        String name=value==null?"":value.strip().toLowerCase(Locale.ROOT);
        if (!name.matches("[a-z0-9][a-z0-9_.-]{2,39}")) {
            throw ApiException.invalid("ACCOUNT_INVALID","账号名须为 3 至 40 个英数字，可包含点、横线或下划线");
        }
        return name;
    }

    private byte[] hash(String password,byte[] salt) {
        if (password==null || password.length()<10 || password.length()>128) {
            throw ApiException.invalid("PASSWORD_INVALID","本地演示密码须为 10 至 128 个字符");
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
