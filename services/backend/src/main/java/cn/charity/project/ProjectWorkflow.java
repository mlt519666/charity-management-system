package cn.charity.project;

import cn.charity.platform.ApiException;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Profile("local & !prod")
public class ProjectWorkflow {
    private final JdbcClient db;
    public ProjectWorkflow(JdbcClient db) { this.db = db; }

    public record Draft(String title, String summary, String beneficiary, String budget, String targetFen,
                        String filingNo, OffsetDateTime startsAt, OffsetDateTime endsAt, String unitFen, Integer totalUnits) {}
    public record Review(String decision, String note) {}
    public record QualificationInput(String evidenceRef, LocalDate validTo) {}
    public record Qualification(String id, String organization, String evidenceRef, LocalDate validTo,
                                String status, String reviewNote) {}
    public record QueueItem(String id, String title, String organization, int revision, String state,
                            String summary, String beneficiary, String budget, String targetFen, String filingNo,
                            String reviewNote, String reviewedBy) {}
    public record UpdateInput(String kind, String body) {}
    public record Update(String id, String projectId, String title, String kind, String body, String state,
                         String reviewNote, OffsetDateTime createdAt) {}
    record State(String fundraiseStatus, Integer publishedRevision, String executionStatus) {}
    record Revision(int revision, String filingNo) {}
    record Pending(String id, int subjectRevision, String state, String requestedBy, String reviewedBy) {}
    record Publication(String projectId, String kind, String state) {}

    private static final String QUEUE = """
        SELECT p.id,v.title,o.name organization,v.revision,r.state,v.summary,
               v.scheme->>'$.beneficiary' beneficiary,v.scheme->>'$.budgetSummary' budget,
               v.target_fen,v.filing_no,r.review_note,r.reviewed_by
        FROM review_request r JOIN project p ON p.id=r.project_id
        JOIN organization o ON o.id=p.org_id
        JOIN project_version v ON v.project_id=p.id AND v.revision=r.subject_revision
        """;
    private static final String QUALIFICATIONS = """
        SELECT q.id,o.name organization,q.evidence_ref,q.valid_to,q.status,q.review_note
        FROM org_qualification q JOIN organization o ON o.id=q.org_id
        """;
    private static final String UPDATES = """
        SELECT u.id,u.project_id,COALESCE(v.title,'') title,u.kind,u.body,u.state,u.review_note,u.created_at
        FROM project_update u JOIN project p ON p.id=u.project_id
        LEFT JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
        """;

    @Transactional
    public Map<String,String> save(UUID actor, UUID org, UUID project, Draft input) {
        membership(actor,org);
        String title = required(input.title(),120,"项目名称");
        String summary = required(input.summary(),2000,"项目说明");
        String beneficiary = required(input.beneficiary(),300,"受益对象");
        String budget = required(input.budget(),800,"预算说明");
        String filing = required(input.filingNo(),80,"备案号");
        if (input.targetFen()==null || !input.targetFen().matches("[1-9][0-9]{0,11}")) {
            throw ApiException.invalid("TARGET_INVALID","募集目标须为正整数分");
        }
        long target=Long.parseLong(input.targetFen());
        Long unit=null;
        if (input.unitFen()!=null || input.totalUnits()!=null) {
            if (input.unitFen()==null || !input.unitFen().matches("[1-9][0-9]{0,5}")
                || input.totalUnits()==null || input.totalUnits()<1
                || Long.parseLong(input.unitFen())*input.totalUnits()!=target) {
                throw ApiException.invalid("UNIT_INVALID","按份募集时，目标须等于每份金额乘以份数");
            }
            unit=Long.parseLong(input.unitFen());
        }
        if (input.startsAt()==null || input.endsAt()==null
            || !input.endsAt().isAfter(input.startsAt()) || !input.endsAt().isAfter(OffsetDateTime.now())) {
            throw ApiException.invalid("PERIOD_INVALID","募集结束时间必须晚于开始时间和当前时间");
        }
        String orgId = org.toString();
        String id;
        int revision = 1;
        if (project == null) {
            id = UUID.randomUUID().toString();
            db.sql("INSERT INTO project(id,org_id,fundraise_status) VALUES(:id,:org,'DRAFT')")
                .param("id",id).param("org",orgId).update();
        } else {
            id = project.toString();
            State state = lockOwned(id,orgId);
            if (!"DRAFT".equals(state.fundraiseStatus()) || state.publishedRevision()!=null) {
                throw ApiException.conflict("DRAFT_REQUIRED","仅可编辑未发布草稿");
            }
            revision = latest(id).revision()+1;
        }
        db.sql("""
            INSERT INTO project_version(project_id,revision,title,summary,target_fen,starts_at,ends_at,filing_no,scheme,
                                        funding_mode,unit_fen,total_units)
            VALUES(:id,:revision,:title,:summary,:target,:starts,:ends,:filing,
                   JSON_OBJECT('beneficiary',:beneficiary,'budgetSummary',:budget),:mode,:unit,:total)
            """).param("id",id).param("revision",revision).param("title",title).param("summary",summary)
            .param("target",target).param("filing",filing).param("mode",unit==null?"AMOUNT":"UNIT")
            .param("unit",unit).param("total",input.totalUnits())
            .param("starts",input.startsAt().withOffsetSameInstant(ZoneOffset.UTC).toLocalDateTime())
            .param("ends",input.endsAt().withOffsetSameInstant(ZoneOffset.UTC).toLocalDateTime())
            .param("beneficiary",beneficiary).param("budget",budget).update();
        audit(actor,"PROJECT_DRAFT_SAVED",id,"DRAFT");
        return Map.of("id",id,"state","DRAFT");
    }

    public Draft draft(UUID actor, UUID org, UUID project) {
        membership(actor,org);
        return db.sql("""
            SELECT v.title,v.summary,v.scheme->>'$.beneficiary' beneficiary,v.scheme->>'$.budgetSummary' budget,
                   v.target_fen,v.filing_no,v.starts_at,v.ends_at,v.unit_fen,v.total_units
            FROM project p JOIN project_version v ON v.project_id=p.id
            WHERE p.org_id=:org AND p.id=:id AND p.fundraise_status='DRAFT'
            ORDER BY v.revision DESC LIMIT 1
            """).param("id",project.toString()).param("org",org.toString())
            .query(Draft.class).optional().orElseThrow(ApiException::missing);
    }

    @Transactional
    public void submit(UUID actor, UUID org, UUID project) {
        membership(actor,org);
        String id = project.toString();
        String orgId = org.toString();
        if (!"DRAFT".equals(lockOwned(id,orgId).fundraiseStatus())) {
            throw ApiException.conflict("DRAFT_REQUIRED","项目不在草稿状态");
        }
        String status = db.sql("SELECT status FROM organization WHERE id=:org FOR SHARE")
            .param("org",orgId).query(String.class).single();
        if (!"VERIFIED".equals(status)) throw ApiException.conflict("QUALIFICATION_REQUIRED","请先完成机构认证");
        Revision revision = latest(id);
        if (revision.filingNo()==null) throw ApiException.invalid("FILING_REQUIRED","请填写备案号");
        db.sql("""
            INSERT INTO review_request(project_id,subject_revision,requested_by,state)
            VALUES(:id,:revision,:actor,'SUBMITTED')
            """).param("id",id).param("revision",revision.revision()).param("actor",actor.toString()).update();
        projectStatus(id,"REVIEW");
        audit(actor,"PROJECT_SUBMITTED",id,"REVIEW");
    }

    public List<QueueItem> queue() {
        return db.sql(QUEUE + " ORDER BY (r.state IN ('SUBMITTED','APPROVED')) DESC,p.updated_at DESC,r.subject_revision DESC LIMIT 100")
            .query(QueueItem.class).list();
    }

    @Transactional
    public void review(UUID actor, UUID project, Review input) {
        String id = project.toString();
        lock(id);
        Pending review = db.sql("""
            SELECT id,subject_revision,state,requested_by,reviewed_by FROM review_request
            WHERE project_id=:id AND state IN ('SUBMITTED','APPROVED') FOR UPDATE
            """).param("id",id).query(Pending.class).optional().orElseThrow(ApiException::missing);
        boolean approved = "APPROVE".equals(input.decision());
        if (!"SUBMITTED".equals(review.state()) || (!approved && !"REJECT".equals(input.decision()))) {
            throw ApiException.conflict("REVIEW_INVALID","当前审核状态或操作无效");
        }
        if (review.requestedBy().equals(actor.toString())) throw ApiException.conflict("SELF_REVIEW","不能审核本人提交的项目");
        String note = approved ? optional(input.note(),500) : required(input.note(),500,"驳回原因");
        db.sql("UPDATE review_request SET state=:state,review_note=:note,reviewed_by=:actor WHERE id=:id")
            .param("state",approved?"APPROVED":"REJECTED").param("note",note)
            .param("actor",actor.toString()).param("id",review.id()).update();
        projectStatus(id,approved?"WAIT_CHANNEL":"DRAFT");
        audit(actor,"PROJECT_REVIEWED",id,approved?"APPROVED":"REJECTED");
    }

    @Transactional
    public void publish(UUID actor, UUID project) {
        String id = project.toString();
        if (!"WAIT_CHANNEL".equals(lock(id).fundraiseStatus())) {
            throw ApiException.conflict("APPROVAL_REQUIRED","只有通过审核的项目可以上架");
        }
        Pending review = db.sql("""
            SELECT id,subject_revision,state,requested_by,reviewed_by FROM review_request
            WHERE project_id=:id AND state='APPROVED' FOR UPDATE
            """).param("id",id).query(Pending.class).optional().orElseThrow(ApiException::missing);
        if (actor.toString().equals(review.reviewedBy())) {
            throw ApiException.conflict("SECOND_REVIEW_REQUIRED","请由另一位有权限的人员确认上架");
        }
        int inserted = db.sql("""
            INSERT INTO project_publication(project_id,revision,public_body)
            SELECT v.project_id,v.revision,JSON_MERGE_PATCH(v.scheme,JSON_OBJECT('title',v.title,'summary',v.summary))
            FROM project_version v JOIN project p ON p.id=v.project_id
            JOIN organization o ON o.id=p.org_id
            WHERE v.project_id=:id AND v.revision=:revision AND v.ends_at>NOW(6) AND o.status='VERIFIED'
            """).param("id",id).param("revision",review.subjectRevision()).update();
        if (inserted!=1) throw ApiException.conflict("PUBLISH_INVALID","请确认机构认证有效且募集尚未截止");
        db.sql("""
            INSERT INTO channel_project(project_id,channel_code,external_project_ref,state,sync_mode)
            VALUES(:id,'MOCK',:id,'ACTIVE','DETAIL')
            """).param("id",id).update();
        db.sql("""
            UPDATE project SET published_revision=:revision,fundraise_status='OPEN',updated_at=NOW(6) WHERE id=:id
            """).param("revision",review.subjectRevision()).param("id",id).update();
        db.sql("UPDATE review_request SET state='APPLIED' WHERE id=:id").param("id",review.id()).update();
        db.sql("""
            INSERT INTO fundraising_show(project_id,starts_at,ends_at,track_id)
            SELECT project_id,GREATEST(starts_at,NOW(6)+INTERVAL 45 SECOND),
                   LEAST(ends_at,GREATEST(starts_at,NOW(6)+INTERVAL 45 SECOND)+INTERVAL 3 MINUTE),
                   (SELECT track_id FROM stage_music_preference WHERE id=1)
            FROM project_version WHERE project_id=:id AND revision=:revision
              AND ends_at>GREATEST(starts_at,NOW(6)+INTERVAL 45 SECOND)
            """).param("id",id).param("revision",review.subjectRevision()).update();
        audit(actor,"PROJECT_PUBLISHED",id,"OPEN");
    }

    @Transactional
    public void pause(UUID actor, UUID project) {
        String id = project.toString();
        if (!"OPEN".equals(lock(id).fundraiseStatus())) throw ApiException.conflict("NOT_OPEN","项目未上架");
        projectStatus(id,"PAUSED");
        audit(actor,"PROJECT_PAUSED",id,"PAUSED");
    }

    @Transactional
    public void resume(UUID actor, UUID project) {
        String id=project.toString();
        if (!"PAUSED".equals(lock(id).fundraiseStatus())) {
            throw ApiException.conflict("PAUSE_REQUIRED","仅可恢复已暂停的项目");
        }
        int changed=db.sql("""
            UPDATE project p JOIN organization o ON o.id=p.org_id
            JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
            SET p.fundraise_status='OPEN',p.updated_at=NOW(6)
            WHERE p.id=:id AND o.status='VERIFIED' AND v.ends_at>NOW(6)
            """).param("id",id).update();
        if (changed!=1) throw ApiException.conflict("RESUME_INVALID","机构认证无效或募集已截止");
        audit(actor,"PROJECT_RESUMED",id,"OPEN");
    }

    public List<Qualification> qualifications(UUID org) {
        if (org==null) return db.sql(QUALIFICATIONS+" ORDER BY (q.status='SUBMITTED') DESC,o.name,q.revision DESC LIMIT 100")
            .query(Qualification.class).list();
        return db.sql(QUALIFICATIONS+" WHERE q.org_id=:org ORDER BY q.revision DESC LIMIT 30")
            .param("org",org.toString()).query(Qualification.class).list();
    }

    @Transactional
    public void submitQualification(UUID actor, UUID org, QualificationInput input) {
        membership(actor,org);
        String evidence = required(input.evidenceRef(),500,"资质材料编号");
        if (input.validTo()==null || input.validTo().isBefore(LocalDate.now(ZoneOffset.UTC))) {
            throw ApiException.invalid("QUALIFICATION_DATE_INVALID","资质有效日期无效");
        }
        String orgId=org.toString();
        db.sql("SELECT id FROM organization WHERE id=:id FOR UPDATE").param("id",orgId).query(String.class).single();
        var pending = db.sql("SELECT id FROM org_qualification WHERE org_id=:org AND status='SUBMITTED'")
            .param("org",orgId).query(String.class).list();
        if (!pending.isEmpty()) throw ApiException.conflict("QUALIFICATION_PENDING","已有待审核的认证申请");
        db.sql("""
            INSERT INTO org_qualification(org_id,qual_type,revision,status,valid_to,evidence_ref)
            SELECT :org,'FUNDRAISING',COALESCE(MAX(revision),0)+1,'SUBMITTED',:valid,:evidence
            FROM org_qualification WHERE org_id=:org AND qual_type='FUNDRAISING'
            """).param("org",orgId).param("valid",input.validTo()).param("evidence",evidence).update();
        db.sql("UPDATE organization SET status='SUBMITTED' WHERE id=:id AND status IN ('DRAFT','CORRECTION')")
            .param("id",orgId).update();
        audit(actor,"QUALIFICATION_SUBMITTED",orgId,"SUBMITTED");
    }

    @Transactional
    public void reviewQualification(UUID actor, UUID qualification, Review input) {
        String id=qualification.toString();
        String org=db.sql("SELECT org_id FROM org_qualification WHERE id=:id")
            .param("id",id).query(String.class).optional().orElseThrow(ApiException::missing);
        db.sql("SELECT id FROM organization WHERE id=:id FOR UPDATE").param("id",org).query(String.class).single();
        boolean approve = approval(input);
        int count=db.sql("""
            UPDATE org_qualification SET status=:status,review_note=:note
            WHERE id=:id AND status='SUBMITTED' AND (:approve=FALSE OR valid_to>=CURRENT_DATE())
            """).param("status",approve?"VERIFIED":"REJECTED").param("note",reviewNote(input,approve))
            .param("id",id).param("approve",approve).update();
        if (count!=1) throw ApiException.conflict("QUALIFICATION_NOT_PENDING","资质已过期或不在待审状态");
        if (approve) {
            db.sql("UPDATE organization SET status='VERIFIED' WHERE id=:id").param("id",org).update();
            db.sql("UPDATE org_member SET status='ACTIVE' WHERE org_id=:id AND status='INVITED'")
                .param("id",org).update();
        }
        else db.sql("UPDATE organization SET status='CORRECTION' WHERE id=:id AND status='SUBMITTED'").param("id",org).update();
        audit(actor,"QUALIFICATION_REVIEWED",id,approve?"VERIFIED":"REJECTED");
    }

    @Transactional
    public void submitUpdate(UUID actor, UUID org, UUID project, UpdateInput input) {
        membership(actor,org);
        String id=project.toString();
        State projectState=lockOwned(id,org.toString());
        if (projectState.publishedRevision()==null || "CLOSED".equals(projectState.executionStatus())) {
            throw ApiException.conflict("PROJECT_NOT_ACTIVE","只有已公示且未结项的项目可提交进展");
        }
        if (!List.of("PROGRESS","CLOSE").contains(input.kind()==null?"":input.kind())) {
            throw ApiException.invalid("UPDATE_KIND_INVALID","请选择进展或结项");
        }
        if ("CLOSE_REVIEW".equals(projectState.executionStatus())) {
            throw ApiException.conflict("CLOSE_PENDING","结项审核中");
        }
        String body=required(input.body(),1200,"公示内容");
        db.sql("INSERT INTO project_update(id,project_id,kind,body) VALUES(:update,:project,:kind,:body)")
            .param("update",UUID.randomUUID().toString()).param("project",id).param("kind",input.kind()).param("body",body).update();
        if ("CLOSE".equals(input.kind())) {
            db.sql("UPDATE project SET execution_status='CLOSE_REVIEW' WHERE id=:id").param("id",id).update();
        }
        audit(actor,"PROJECT_UPDATE_SUBMITTED",id,input.kind());
    }

    public List<Update> updates(UUID org) {
        if (org==null) return db.sql(UPDATES+" ORDER BY (u.state='SUBMITTED') DESC,u.created_at DESC LIMIT 100")
            .query(Update.class).list();
        return db.sql(UPDATES+" WHERE p.org_id=:org ORDER BY u.created_at DESC LIMIT 100")
            .param("org",org.toString()).query(Update.class).list();
    }

    @Transactional
    public void reviewUpdate(UUID actor, UUID update, Review input) {
        String id=update.toString();
        Publication publication=db.sql("SELECT project_id,kind,state FROM project_update WHERE id=:id")
            .param("id",id).query(Publication.class).optional().orElseThrow(ApiException::missing);
        State project=lock(publication.projectId());
        if ("CLOSED".equals(project.executionStatus())) throw ApiException.conflict("PROJECT_CLOSED","项目已结项");
        boolean approve=approval(input);
        int changed=db.sql("""
            UPDATE project_update SET state=:state,review_note=:note,published_at=IF(:approve,NOW(6),NULL)
            WHERE id=:id AND state='SUBMITTED'
            """).param("state",approve?"PUBLISHED":"REJECTED").param("note",reviewNote(input,approve))
            .param("approve",approve).param("id",id).update();
        if (changed!=1) throw ApiException.conflict("UPDATE_NOT_PENDING","该公示申请已处理");
        if ("CLOSE".equals(publication.kind())) {
            db.sql("UPDATE project SET execution_status=:state,updated_at=NOW(6) WHERE id=:id")
                .param("state",approve?"CLOSED":"RUNNING").param("id",publication.projectId()).update();
            if (approve) {
                projectStatus(publication.projectId(),"CLOSED");
                db.sql("UPDATE project_update SET state='REJECTED',review_note='项目已结项' WHERE project_id=:id AND state='SUBMITTED'")
                    .param("id",publication.projectId()).update();
            }
        }
        audit(actor,"PROJECT_UPDATE_REVIEWED",id,approve?"PUBLISHED":"REJECTED");
    }

    private void membership(UUID actor, UUID org) {
        db.sql("""
            SELECT m.org_id FROM org_member m JOIN staff_identity s ON s.id=m.staff_id
            WHERE m.org_id=:org AND m.staff_id=:actor AND m.status='ACTIVE' AND s.status='ACTIVE'
            """).param("org",org.toString()).param("actor",actor.toString()).query(String.class)
            .optional().orElseThrow(ApiException::missing);
    }

    private State lockOwned(String id,String org) {
        return db.sql("""
            SELECT fundraise_status,published_revision,execution_status FROM project WHERE id=:id AND org_id=:org FOR UPDATE
            """).param("id",id).param("org",org).query(State.class).optional().orElseThrow(ApiException::missing);
    }

    private State lock(String id) {
        return db.sql("SELECT fundraise_status,published_revision,execution_status FROM project WHERE id=:id FOR UPDATE")
            .param("id",id).query(State.class).optional().orElseThrow(ApiException::missing);
    }

    private Revision latest(String id) {
        return db.sql("SELECT revision,filing_no FROM project_version WHERE project_id=:id ORDER BY revision DESC LIMIT 1")
            .param("id",id).query(Revision.class).single();
    }

    private void projectStatus(String id,String status) {
        db.sql("UPDATE project SET fundraise_status=:status,updated_at=NOW(6) WHERE id=:id")
            .param("id",id).param("status",status).update();
    }

    public void audit(UUID actor,String action,String target,String status) {
        db.sql("""
            INSERT INTO audit_log(actor_ref,action_code,target_ref,after_safe)
            VALUES(:actor,:action,:target,JSON_OBJECT('status',:status))
            """).param("actor",actor.toString()).param("action",action).param("target",target).param("status",status).update();
    }

    public static boolean approval(Review input) {
        if ("APPROVE".equals(input.decision())) return true;
        if ("REJECT".equals(input.decision())) return false;
        throw ApiException.invalid("DECISION_INVALID","请选择通过或驳回");
    }

    public static String reviewNote(Review input,boolean approve) {
        return approve ? optional(input.note(),500) : required(input.note(),500,"驳回原因");
    }

    public static String required(String value,int max,String field) {
        String text = optional(value,max);
        if (text.isEmpty()) throw ApiException.invalid("FIELD_REQUIRED",field+"不能为空");
        return text;
    }

    public static String optional(String value,int max) {
        String text = value==null?"":value.strip();
        if (text.length()>max) throw ApiException.invalid("FIELD_TOO_LONG","输入内容超过 "+max+" 字");
        return text;
    }
}
