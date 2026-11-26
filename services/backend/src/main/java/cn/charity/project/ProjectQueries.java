package cn.charity.project;

import cn.charity.platform.ApiException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
@Profile("local & !prod")
public class ProjectQueries {
    private final JdbcClient db;

    public ProjectQueries(JdbcClient db) { this.db = db; }

    public record Project(UUID id, String title, String summary, String organization, String status,
                          String targetFen, String netFen, boolean donationOpen, String category,
                          String unitFen, Integer totalUnits, Long remainingUnits) {}

    public record ProjectDetails(UUID id, String title, String summary, String organization, String status,
                                 String targetFen, String netFen, boolean donationOpen, String category, String filingNo,
                                 String unitFen, Integer totalUnits, Long remainingUnits,
                                 OffsetDateTime startsAt, OffsetDateTime endsAt, OffsetDateTime publishedAt,
                                 String beneficiary, String budgetSummary, String progressSummary) {}

    private static final String PUBLIC_FIELDS = """
        SELECT p.id, pub.public_body->>'$.title' title, pub.public_body->>'$.summary' summary,
               o.name organization, CASE WHEN p.fundraise_status='OPEN' AND NOW(6)>=v.ends_at THEN 'CLOSED'
                    WHEN p.fundraise_status='OPEN' AND v.funding_mode='UNIT'
                         AND COALESCE(f.total,0)>=v.target_fen THEN 'SOLD_OUT'
                    ELSE p.fundraise_status END status, v.target_fen target_fen,
               COALESCE(f.total,0) net_fen,
               (p.fundraise_status='OPEN' AND o.status='VERIFIED' AND now() >= v.starts_at
                AND now() < v.ends_at AND (v.funding_mode='AMOUNT' OR COALESCE(f.total,0)<v.target_fen) AND EXISTS (
                  SELECT 1 FROM channel_project c WHERE c.project_id=p.id
                    AND c.channel_code='MOCK' AND c.state='ACTIVE')) donation_open,
               COALESCE(pub.public_body->>'$.category','PROJECT') category,
               v.unit_fen,v.total_units,CASE WHEN v.funding_mode='UNIT'
                   THEN GREATEST(0, v.total_units - (COALESCE(f.total,0) DIV v.unit_fen)) END remaining_units
        """;

    private static final String PUBLIC_SOURCE = """
        FROM project p JOIN organization o ON o.id=p.org_id
        JOIN project_version v ON (v.project_id,v.revision)=(p.id,p.published_revision)
        JOIN project_publication pub ON (pub.project_id,pub.revision)=(v.project_id,v.revision)
        LEFT JOIN LATERAL (
            SELECT sum(d.paid_fen-d.refunded_fen) total FROM donation d
            JOIN channel_project c ON c.id=d.channel_project_id WHERE c.project_id=p.id
        ) f ON true
        """;

    public List<Project> publicProjects() {
        return db.sql(PUBLIC_FIELDS + PUBLIC_SOURCE + " ORDER BY p.id LIMIT 100").query(Project.class).list();
    }

    public ProjectDetails publicProject(UUID project) {
        return db.sql(PUBLIC_FIELDS + """
            , v.filing_no, v.starts_at, v.ends_at, pub.published_at,
              NULLIF(pub.public_body->>'$.beneficiary', 'null') beneficiary,
              NULLIF(pub.public_body->>'$.budgetSummary', 'null') budget_summary,
              COALESCE((SELECT body FROM project_update u WHERE u.project_id=p.id AND u.state='PUBLISHED'
                        ORDER BY u.published_at DESC,u.id DESC LIMIT 1),
                       NULLIF(pub.public_body->>'$.progressSummary', 'null')) progress_summary
            """ + PUBLIC_SOURCE + " WHERE p.id=:id")
            .param("id",project.toString()).query(ProjectDetails.class).optional()
            .orElseThrow(ApiException::missing);
    }

    public record PublicProgress(UUID id, String kind, String body, OffsetDateTime publishedAt) {}

    public List<PublicProgress> publicProgress(UUID project) {
        String id = project.toString();
        db.sql("SELECT id FROM project WHERE id=:id AND published_revision IS NOT NULL")
            .param("id",id).query(String.class).optional().orElseThrow(ApiException::missing);
        return db.sql("""
            SELECT u.id,u.kind,u.body,u.published_at FROM project_update u
            WHERE u.project_id=:id AND u.state='PUBLISHED'
            UNION ALL
            SELECT p.id,'PROGRESS',pub.public_body->>'$.progressSummary',pub.published_at
            FROM project p JOIN project_publication pub ON pub.project_id=p.id AND pub.revision=p.published_revision
            WHERE p.id=:id AND NULLIF(pub.public_body->>'$.progressSummary','null') IS NOT NULL
            ORDER BY published_at DESC,id DESC LIMIT 50
            """).param("id",id).query(PublicProgress.class).list();
    }

    public record OrgProject(UUID id, String title, String status, String targetFen, String netFen,
                             long donors, long donations, String reviewNote) {}

    private static final String ORG_LIST = """
        SELECT p.id, v.title, p.fundraise_status status, v.target_fen target_fen,
               COALESCE(sum(d.paid_fen-d.refunded_fen),0) net_fen,
               COUNT(DISTINCT CASE WHEN d.paid_fen>d.refunded_fen THEN d.user_id END) donors,
               COUNT(CASE WHEN d.paid_fen>d.refunded_fen THEN 1 END) donations,
               (SELECT r.review_note FROM review_request r WHERE r.project_id=p.id
                ORDER BY r.subject_revision DESC,r.id DESC LIMIT 1) review_note
        FROM project p JOIN org_member m ON m.org_id=p.org_id AND m.status='ACTIVE'
        JOIN staff_identity s ON s.id=m.staff_id AND s.status='ACTIVE'
        JOIN LATERAL (SELECT title,target_fen FROM project_version v
                      WHERE v.project_id=p.id ORDER BY revision DESC LIMIT 1) v ON true
        LEFT JOIN channel_project c ON c.project_id=p.id
        LEFT JOIN donation d ON d.channel_project_id=c.id
        WHERE m.staff_id=:actor AND p.org_id=:org
        """;

    private static final String GROUP_ORG = " GROUP BY p.id,v.title,v.target_fen ORDER BY p.id";

    public List<OrgProject> organizationProjects(UUID actor, UUID org) {
        return db.sql(ORG_LIST + GROUP_ORG + " LIMIT 100").param("actor",actor.toString()).param("org",org.toString())
            .query(OrgProject.class).list();
    }

    public OrgProject organizationProject(UUID actor, UUID org, UUID project) {
        return db.sql(ORG_LIST + " AND p.id=:id" + GROUP_ORG).param("actor",actor.toString()).param("org",org.toString())
            .param("id",project.toString()).query(OrgProject.class).optional().orElseThrow(ApiException::missing);
    }
}
