package cn.charity.identity;

import cn.charity.platform.ApiException;
import cn.charity.project.ProjectWorkflow;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class RosterWorkbooks {
    private static final Set<String> ROLES=Set.of("SYSTEM_ADMIN","REVIEWER","FINANCE","AUDITOR","ORG_REGISTRAR");
    private final JdbcClient db;
    private final LocalAccounts accounts;
    public RosterWorkbooks(JdbcClient db,LocalAccounts accounts) { this.db=db; this.accounts=accounts; }

    public record SheetRow(int row,List<String> values) {}
    public record SheetInput(List<SheetRow> rows) {}
    public record RowCheck(int row,String key,List<String> errors) {}
    public record OrganizationProfile(String creditCode,String organization,String evidenceRef,LocalDate validTo,Boolean enabled) {}

    public List<OrganizationProfile> organizations() {
        return db.sql("SELECT credit_code,organization,evidence_ref,valid_to,enabled FROM organization_registration_profile ORDER BY credit_code")
            .query(OrganizationProfile.class).list();
    }

    public List<RowCheck> preview(String kind,SheetInput input) {
        return inspect(kind,input);
    }

    @Transactional
    public void confirm(UUID actor,String kind,SheetInput input) {
        if (inspect(kind,input).stream().anyMatch(row->!row.errors().isEmpty()))
            throw ApiException.conflict("WORKBOOK_CHANGED","清单已有变动或表格包含错误，请重新预览");
        boolean staff=kind.equals("staff");
        for (SheetRow row:input.rows().stream().sorted(java.util.Comparator.comparing(RosterWorkbooks::key)).toList()) {
            try {
                if (staff) accounts.insertRoster(actor,staff(row.values()));
                else store(actor,organization(row.values()),false);
            } catch (DuplicateKeyException duplicate) {
                throw ApiException.conflict("WORKBOOK_DUPLICATE","清单已有重复条目，请重新预览");
            }
        }
    }

    @Transactional
    public void saveOrganization(UUID actor,OrganizationProfile profile) {
        store(actor,validateProfile(profile),true);
    }

    @Transactional
    public void updateOrganization(UUID actor,String previous,OrganizationProfile input) {
        var p=validateProfile(input);
        try {
            if(db.sql("""
                UPDATE organization_registration_profile SET credit_code=:credit,organization=:name,
                  evidence_ref=:evidence,valid_to=:date,enabled=COALESCE(:enabled,enabled) WHERE credit_code=:previous
                """).param("credit",p.creditCode()).param("name",p.organization()).param("evidence",p.evidenceRef())
                .param("date",p.validTo()).param("enabled",input.enabled()).param("previous",previous.toUpperCase(Locale.ROOT)).update()!=1)
                throw ApiException.missing();
        } catch(DuplicateKeyException duplicate) {
            throw ApiException.conflict("ORG_PROFILE_EXISTS","该统一社会信用代码已在注册清单中");
        }
        auditOrganization(actor,p.creditCode(),"UPDATED");
    }

    @Transactional
    public void toggleOrganization(UUID actor,String code,boolean enabled) {
        if(db.sql("UPDATE organization_registration_profile SET enabled=:enabled WHERE credit_code=:code")
            .param("enabled",enabled).param("code",code.toUpperCase(Locale.ROOT)).update()!=1)throw ApiException.missing();
        auditOrganization(actor,code,enabled?"ENABLED":"DISABLED");
    }

    private static OrganizationProfile validateProfile(OrganizationProfile profile) {
        if (profile.validTo()==null) throw ApiException.invalid("PROFILE_DATE","请填写资质有效期");
        return organization(List.of(safe(profile.creditCode()),safe(profile.organization()),safe(profile.evidenceRef()),profile.validTo().toString()));
    }

    private static String safe(String s) { return s==null?"":s; }
    private void store(UUID actor,OrganizationProfile p,boolean replace) {
        db.sql("""
            INSERT INTO organization_registration_profile(credit_code,organization,evidence_ref,valid_to)
            VALUES(:code,:name,:evidence,:date)
            """+(replace?" ON DUPLICATE KEY UPDATE organization=:name,evidence_ref=:evidence,valid_to=:date":""))
            .param("code",p.creditCode()).param("name",p.organization()).param("evidence",p.evidenceRef()).param("date",p.validTo()).update();
        auditOrganization(actor,p.creditCode(),"SAVED");
    }
    private void auditOrganization(UUID actor,String code,String state) {
        db.sql("""
            INSERT INTO audit_log(actor_ref,action_code,target_ref,after_safe)
            VALUES(:actor,'ORG_PROFILE_SAVED',:code,JSON_OBJECT('status',:state))
            """).param("actor",actor.toString()).param("code",code).param("state",state).update();
    }

    private List<RowCheck> inspect(String kind,SheetInput input) {
        boolean staff;
        if ("staff".equals(kind)) staff=true;
        else if ("organizations".equals(kind)) staff=false;
        else throw ApiException.missing();
        if (input.rows()==null || input.rows().isEmpty() || input.rows().size()>100)
            throw ApiException.invalid("WORKBOOK_SIZE","每份表格请填写 1 至 100 条资料");
        var lineNumbers=new HashSet<Integer>();
        for (SheetRow row:input.rows()) {
            if (row==null || row.row()<2 || !lineNumbers.add(row.row()))
                throw ApiException.invalid("WORKBOOK_ROWS","表格行号无效，请重新选择 Excel 文件");
        }
        var keys=new HashSet<String>();
        var duplicates=new HashSet<String>();
        for (SheetRow row:input.rows()) { String key=key(row); if (!key.isEmpty()&&!keys.add(key)) duplicates.add(key); }
        var result=new ArrayList<RowCheck>();
        for (SheetRow row:input.rows()) {
            String key=key(row);
            var errors=new ArrayList<String>();
            try { if (staff) staff(row.values()); else organization(row.values()); }
            catch (ApiException invalid) { errors.add(invalid.getMessage()); }
            if (duplicates.contains(key)) errors.add("与本文件其他行重复");
            if (!key.isEmpty() && key.length()<=40 && db.sql(
                staff?"SELECT staff_number FROM staff_registration_roster WHERE staff_number=:key"
                    :"SELECT credit_code FROM organization_registration_profile WHERE credit_code=:key")
                    .param("key",key).query(String.class).optional().isPresent())
                errors.add("与现有清单重复");
            result.add(new RowCheck(row.row(),key,errors));
        }
        return result;
    }

    private static String key(SheetRow row) {
        return row.values()==null||row.values().isEmpty()?"":safe(row.values().getFirst()).strip().toUpperCase(Locale.ROOT);
    }
    private static List<String> cells(List<String> input) {
        if (input==null || input.size()!=4) throw ApiException.invalid("WORKBOOK_COLUMNS","请使用模板的四列");
        return input.stream().map(cell->safe(cell).strip()).toList();
    }
    private static LocalAccounts.RosterInput staff(List<String> input) {
        var v=cells(input);
        if (!v.get(0).matches("[A-Za-z0-9][A-Za-z0-9_-]{1,39}"))
            throw ApiException.invalid("WORKBOOK_NUMBER","工号须为 2 至 40 位英数字、横线或下划线");
        if (v.get(1).length()<12 || v.get(1).length()>128)
            throw ApiException.invalid("WORKBOOK_CODE","登记码须为 12 至 128 个字符，导出的清单需要重新填写此列");
        String role=switch(v.get(2)) {
            case "系统管理员" -> "SYSTEM_ADMIN"; case "运营审核" -> "REVIEWER";
            case "财务" -> "FINANCE"; case "审计只读" -> "AUDITOR"; case "资质与舞台管理员" -> "ORG_REGISTRAR"; default -> v.get(2);
        };
        if (!ROLES.contains(role)) throw ApiException.invalid("WORKBOOK_ROLE","请选择清单支持的平台岗位");
        if (!v.get(3).matches("[1-9][0-9]?") || Integer.parseInt(v.get(3))>90)
            throw ApiException.invalid("WORKBOOK_DAYS","有效期填写 1 至 90 的整数天数");
        return new LocalAccounts.RosterInput(v.get(0),v.get(1),role,Integer.parseInt(v.get(3)));
    }
    private static OrganizationProfile organization(List<String> input) {
        var v=cells(input);
        String code=v.get(0).toUpperCase(Locale.ROOT);
        if (!code.matches("[0-9A-Z]{18}")) throw ApiException.invalid("WORKBOOK_CREDIT","统一社会信用代码须为 18 位英数字");
        LocalDate day;
        try { day=LocalDate.parse(v.get(3)); }
        catch (java.time.format.DateTimeParseException failure) { throw ApiException.invalid("WORKBOOK_DATE","日期格式为 YYYY-MM-DD"); }
        if (day.isBefore(LocalDate.now(ZoneOffset.ofHours(8)))) throw ApiException.invalid("WORKBOOK_DATE","资质有效期已过");
        return new OrganizationProfile(code,ProjectWorkflow.required(v.get(1),150,"机构名称"),
            ProjectWorkflow.required(v.get(2),500,"资质材料编号"),day,true);
    }
}
