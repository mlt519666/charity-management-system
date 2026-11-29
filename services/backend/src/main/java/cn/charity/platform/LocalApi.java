package cn.charity.platform;

import cn.charity.donation.ChannelInbox;
import cn.charity.donation.ChannelWorker;
import cn.charity.donation.DonationService;
import cn.charity.donation.MockChannel;
import cn.charity.home.HomeService;
import cn.charity.identity.LocalSessions;
import cn.charity.identity.LocalAccounts;
import cn.charity.identity.RosterWorkbooks;
import cn.charity.project.ProjectQueries;
import cn.charity.project.ProjectWorkflow;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.time.OffsetDateTime;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

@RestController
@Profile("local & !prod")
public class LocalApi {
    private final LocalSessions sessions;
    private final ProjectQueries projects;
    private final DonationService donations;
    private final MockChannel channel;
    private final HomeService home;
    private final JdbcClient db;
    private final ProjectWorkflow workflow;
    private final LocalOperations operations;
    private final LocalAccounts accounts;
    private final ChannelWorker worker;
    private final RosterWorkbooks workbooks;
    private final FundraisingShows shows;
    private final StageMusic music;

    public LocalApi(LocalSessions sessions, ProjectQueries projects, DonationService donations,
                    MockChannel channel, HomeService home, JdbcClient db, ProjectWorkflow workflow,
                    LocalOperations operations, LocalAccounts accounts, ChannelWorker worker,
                    RosterWorkbooks workbooks,FundraisingShows shows,StageMusic music) {
        this.sessions = sessions;
        this.projects = projects;
        this.donations = donations;
        this.channel = channel;
        this.home = home;
        this.db = db;
        this.workflow = workflow;
        this.operations = operations;
        this.accounts = accounts;
        this.worker = worker;
        this.workbooks=workbooks;
        this.shows=shows;
        this.music=music;
    }

    public record SessionInput(String role) {}
    public record HandoffInput(UUID consentId) {}
    public record AmountInput(String amountFen) {}
    public record StatusInput(String status) {}
    public record SeatInput(Integer seat) {}
    public record ActInput(String act) {}
    public record EnableInput(boolean enabled) {}

    @GetMapping("/api/v1/stage/shows")
    List<FundraisingShows.Show> shows() { return shows.shows(); }

    @GetMapping("/api/v1/stage/music-archive")
    List<StageMusic.Recording> stageMusicArchive(@RequestParam(required=false) UUID show) { return music.archive(show); }

    @GetMapping("/api/v1/stage/shows/{id}/music")
    ResponseEntity<Resource> showAudio(@PathVariable UUID id) {
        var track=music.audio(id);
        return ResponseEntity.ok().cacheControl(CacheControl.noStore())
            .header("X-Content-Type-Options","nosniff").contentType(MediaType.parseMediaType(track.mimeType()))
            .body(new ByteArrayResource(track.audio()));
    }

    @GetMapping("/api/v1/admin/stage-music")
    List<StageMusic.Track> stageMusic(HttpServletRequest request) {
        registeredAdmin(request,"REGISTRY");
        return music.current();
    }

    @PostMapping(value="/api/v1/admin/stage-music",consumes=MediaType.MULTIPART_FORM_DATA_VALUE)
    StageMusic.Track uploadMusic(@RequestParam String title,@RequestParam MultipartFile file,HttpServletRequest request) throws IOException {
        registeredAdmin(request,"REGISTRY");
        return music.choose(title,file);
    }

    @PostMapping("/api/v1/admin/stage-music/reset")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resetMusic(HttpServletRequest request) {
        registeredAdmin(request,"REGISTRY");
        music.reset();
    }

    @GetMapping("/api/v1/stage/shows/{id}/audience")
    FundraisingShows.Audience audience(@PathVariable UUID id,HttpServletRequest request) {
        return shows.audience(sessions.require(request,"user"),id);
    }

    @PostMapping("/api/v1/stage/shows/{id}/seat")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void seat(@PathVariable UUID id,@RequestBody SeatInput input,HttpServletRequest request) {
        shows.sit(sessions.require(request,"user"),id,input.seat());
    }

    @PostMapping("/api/v1/stage/shows/{id}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leaveShow(@PathVariable UUID id,HttpServletRequest request) {
        shows.leave(sessions.require(request,"user"),id);
    }

    @PostMapping("/api/v1/stage/shows/{id}/reward")
    Map<String,Integer> showReward(@PathVariable UUID id,HttpServletRequest request) {
        return Map.of("points",shows.reward(sessions.require(request,"user"),id));
    }

    @PostMapping("/api/v1/stage/shows/{id}/perform")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void performShow(@PathVariable UUID id,@RequestBody ActInput input,HttpServletRequest request) {
        shows.perform(sessions.require(request,"user"),id,input.act());
    }

    @PostMapping("/api/v1/stage/shows/{id}/backstage")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leaveShowStage(@PathVariable UUID id,HttpServletRequest request) {
        shows.leaveStage(sessions.require(request,"user"),id);
    }

    private UUID registeredAdmin(HttpServletRequest request,String capability) {
        UUID actor=sessions.requireCapability(request,capability);
        sessions.account(request);
        return actor;
    }

    @GetMapping("/api/v1/admin/organization-registration-profiles")
    List<RosterWorkbooks.OrganizationProfile> organizationProfiles(HttpServletRequest request) {
        registeredAdmin(request,"REGISTRY");
        return workbooks.organizations();
    }

    @PostMapping("/api/v1/admin/organization-registration-profiles")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveOrganizationProfile(@RequestBody RosterWorkbooks.OrganizationProfile input,HttpServletRequest request) {
        workbooks.saveOrganization(registeredAdmin(request,"REGISTRY"),input);
    }

    @PutMapping("/api/v1/admin/organization-registration-profiles/{code}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void editOrganizationProfile(@PathVariable String code,@RequestBody RosterWorkbooks.OrganizationProfile input,HttpServletRequest request) {
        workbooks.updateOrganization(registeredAdmin(request,"REGISTRY"),code,input);
    }

    @PostMapping("/api/v1/admin/organization-registration-profiles/{code}/enabled")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void enableOrganizationProfile(@PathVariable String code,@RequestBody EnableInput input,HttpServletRequest request) {
        workbooks.toggleOrganization(registeredAdmin(request,"REGISTRY"),code,input.enabled());
    }

    @PostMapping("/api/v1/admin/registration-workbooks/{kind}/preview")
    List<RosterWorkbooks.RowCheck> workbookPreview(@PathVariable String kind,@RequestBody RosterWorkbooks.SheetInput input,HttpServletRequest request) {
        registeredAdmin(request,"organizations".equals(kind)?"REGISTRY":"SETTINGS");
        return workbooks.preview(kind,input);
    }

    @PostMapping("/api/v1/admin/registration-workbooks/{kind}/confirm")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void workbookConfirm(@PathVariable String kind,@RequestBody RosterWorkbooks.SheetInput input,HttpServletRequest request) {
        workbooks.confirm(registeredAdmin(request,"organizations".equals(kind)?"REGISTRY":"SETTINGS"),kind,input);
    }

    @GetMapping("/api/v1/health")
    Map<String,String> health() {
        db.sql("SELECT 1").query(Integer.class).single();
        return Map.of("status","UP","mode","LOCAL_DEMO");
    }

    @PostMapping("/api/v1/demo/session")
    Map<String,String> enter(@RequestBody SessionInput input,HttpServletRequest request,HttpServletResponse response) {
        return sessions.enter(input.role(),request,response);
    }

    @PostMapping("/api/v1/auth/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logout(HttpServletRequest request,HttpServletResponse response) {
        sessions.signOut(request,response);
    }

    @PostMapping("/api/v1/auth/register")
    ResponseEntity<Map<String,UUID>> register(@RequestBody LocalAccounts.Registration input,HttpServletRequest request,HttpServletResponse response) {
        UUID user=accounts.register(input);
        String role=LocalAccounts.identity(input.identity());
        if ("org".equals(role)) return ResponseEntity.accepted().body(Map.of("userId",user));
        sessions.signIn(request,user,accounts.actor(user,role),role,0);
        sessions.remember(request,response,user,role,0,false);
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("userId",user));
    }

    @PostMapping("/api/v1/auth/login")
    Map<String,UUID> login(@RequestBody LocalAccounts.Credentials input,HttpServletRequest request,HttpServletResponse response) {
        var login=accounts.login(input);
        UUID user=login.userId();
        String role=LocalAccounts.identity(input.identity());
        sessions.signIn(request,user,accounts.actor(user,role),role,login.sessionVersion());
        sessions.remember(request,response,user,role,login.sessionVersion(),Boolean.TRUE.equals(input.remember()));
        return Map.of("userId",user);
    }

    @GetMapping("/api/v1/auth/session")
    Map<String,Object> currentSession(HttpServletRequest request) { return sessions.identity(request); }

    @PostMapping("/api/v1/me/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void logoutUser(HttpServletRequest request,HttpServletResponse response) {
        sessions.signOut(request,response);
    }

    @PostMapping("/api/v1/me/recovery-code")
    Map<String,String> recoveryCode(HttpServletRequest request) {
        return Map.of("code",accounts.recoveryCode(sessions.account(request)));
    }

    @PostMapping("/api/v1/auth/recover")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void recover(@RequestBody LocalAccounts.Recovery input) { accounts.recover(input); }

    @PostMapping("/api/v1/admin/users/{id}/recovery-code")
    Map<String,String> issueRecovery(@PathVariable UUID id,HttpServletRequest request) {
        UUID staff=sessions.requireCapability(request,"SETTINGS");
        sessions.account(request);
        String code=accounts.recoveryCode(id);
        db.sql("""
            INSERT INTO audit_log(actor_ref,action_code,target_ref,after_safe)
            VALUES(:actor,'PASSWORD_RECOVERY_ISSUED',:target,JSON_OBJECT('status','ISSUED'))
            """).param("actor",staff.toString()).param("target",id.toString()).update();
        return Map.of("code",code);
    }

    @GetMapping("/api/v1/projects")
    List<ProjectQueries.Project> projects() { return projects.publicProjects(); }

    @GetMapping("/api/v1/projects/{id}")
    ProjectQueries.ProjectDetails project(@PathVariable UUID id) { return projects.publicProject(id); }

    @GetMapping("/api/v1/projects/{id}/progress")
    List<ProjectQueries.PublicProgress> progress(@PathVariable UUID id) { return projects.publicProgress(id); }

    @PostMapping("/api/v1/me/consents")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,UUID> consent(HttpServletRequest request) {
        return Map.of("consentId",donations.grantDemoConsent(sessions.require(request,"user")));
    }

    @PostMapping("/api/v1/projects/{id}/channel-handoffs")
    @ResponseStatus(HttpStatus.CREATED)
    DonationService.HandoffView handoff(@PathVariable UUID id, @RequestHeader("Idempotency-Key") UUID key,
                                     @RequestBody HandoffInput input, HttpServletRequest request) {
        if (input.consentId() == null) throw ApiException.invalid("CONSENT_REQUIRED","请选择同步本次模拟捐赠");
        return donations.handoff(sessions.require(request,"user"),id,key,input.consentId());
    }

    @GetMapping("/api/v1/me/handoffs/{id}")
    DonationService.Result result(@PathVariable UUID id, HttpServletRequest request) {
        return donations.result(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/me/donations/{id}")
    DonationService.Receipt receipt(@PathVariable UUID id, HttpServletRequest request) {
        return donations.receipt(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/me/timeline")
    List<DonationService.Receipt> timeline(HttpServletRequest request) {
        return donations.timeline(sessions.require(request,"user"));
    }

    @GetMapping("/api/v1/me/overflow-notes")
    List<ChannelWorker.OverflowNote> overflowNotes(HttpServletRequest request) {
        return worker.overflowNotes(sessions.require(request,"user"));
    }

    @PostMapping("/api/v1/org/projects/{id}/overflow-refund")
    ChannelWorker.OverflowResult overflowRefund(@PathVariable UUID id, HttpServletRequest request) {
        return worker.refundOverflow(sessions.organization(request),id);
    }

    @PostMapping("/api/v1/plaza/dance")
    LocalOperations.Dance dance(@RequestBody LocalOperations.DanceInput input, HttpServletRequest request) {
        return operations.dance(sessions.require(request,"user"),input);
    }

    public record DanceInviteInput(UUID friendId) {}
    public record DanceInviteReply(Boolean accept) {}

    @PostMapping("/api/v1/plaza/dance-invitations")
    LocalOperations.DanceInvite inviteDance(@RequestBody DanceInviteInput input,HttpServletRequest request) {
        return operations.inviteDance(sessions.require(request,"user"),input.friendId());
    }

    @PostMapping("/api/v1/plaza/dance-invitations/{id}/respond")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void respondToDanceInvite(@PathVariable UUID id,@RequestBody DanceInviteReply input,HttpServletRequest request) {
        UUID user=sessions.require(request,"user");
        if (input.accept()==null) throw ApiException.invalid("DANCE_INVITE_REPLY","请选择接受或婉拒");
        operations.respondToDanceInvite(user,id,input.accept());
    }

    @GetMapping("/api/v1/me/friends")
    List<LocalOperations.Friend> friends(HttpServletRequest request) {
        return operations.friends(sessions.require(request,"user"));
    }

    @PostMapping("/api/v1/plaza/dance-invitations/{id}/withdraw")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void withdrawDanceInvite(@PathVariable UUID id,HttpServletRequest request) {
        operations.withdrawDanceInvite(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/me/pig")
    HomeService.Pig pig(HttpServletRequest request) { return home.pig(sessions.require(request,"user")); }

    @GetMapping("/api/v1/me/pig/wardrobe")
    HomeService.Wardrobe wardrobe(HttpServletRequest request) { return home.wardrobe(sessions.require(request,"user")); }

    @PostMapping("/api/v1/me/pig/wardrobe")
    HomeService.Wardrobe outfit(@RequestBody HomeService.OutfitInput input,HttpServletRequest request) {
        return home.outfit(sessions.require(request,"user"),input);
    }

    @PostMapping("/api/v1/me/pig/feed")
    HomeService.Feeding feed(@RequestHeader("Idempotency-Key") UUID key, HttpServletRequest request) {
        return home.feed(sessions.require(request,"user"),key);
    }

    @PostMapping("/api/v1/plaza/free-heart")
    Map<String,Object> heart(HttpServletRequest request) { return home.grant(sessions.require(request,"user")); }

    @PostMapping("/api/v1/demo/channel/handoffs/{id}/payment")
    ResponseEntity<ChannelInbox.Accepted> mockPayment(@PathVariable UUID id, @RequestBody AmountInput input,
                                                       HttpServletRequest request) {
        donations.ensurePaymentAllowed(sessions.require(request,"user"),id);
        var owner=donations.ownedHandoff(sessions.require(request,"user"),id);
        if (!"ADULT".equals(owner.ageBand())
            && new MockChannel.Event(null,"PAY",id,"CNY",input.amountFen()).amount()>MockChannel.MINOR_MAX_FEN) {
            throw ApiException.invalid("MINOR_LIMIT","未成年用户每笔模拟捐赠最多 100 元");
        }
        return accepted(channel.payment(id,input.amountFen()));
    }

    @PostMapping(value="/integrations/v1/mock/events", consumes="application/json")
    ResponseEntity<ChannelInbox.Accepted> callback(@RequestBody byte[] body,
        @RequestHeader("X-Mock-Timestamp") String timestamp, @RequestHeader("X-Mock-Signature") String signature) {
        return accepted(channel.receive(body,timestamp,signature));
    }

    private ResponseEntity<ChannelInbox.Accepted> accepted(ChannelInbox.Accepted accepted) {
        return ResponseEntity.status("CONFLICT".equals(accepted.disposition()) ? 409 : 202).body(accepted);
    }

    @GetMapping("/api/v1/org/projects")
    List<ProjectQueries.OrgProject> orgProjects(HttpServletRequest request) {
        return projects.organizationProjects(sessions.require(request,"org"),sessions.organization(request));
    }

    @GetMapping("/api/v1/org/projects/{id}/dashboard")
    ProjectQueries.OrgProject dashboard(@PathVariable UUID id,HttpServletRequest request) {
        return projects.organizationProject(sessions.require(request,"org"),sessions.organization(request),id);
    }

    @GetMapping("/api/v1/org/qualifications")
    List<ProjectWorkflow.Qualification> orgQualifications(HttpServletRequest request) {
        sessions.require(request,"org");
        return workflow.qualifications(sessions.organization(request));
    }

    @PostMapping("/api/v1/org/qualifications")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void submitQualification(@RequestBody ProjectWorkflow.QualificationInput input,HttpServletRequest request) {
        workflow.submitQualification(sessions.require(request,"org"),sessions.organization(request),input);
    }

    @PostMapping("/api/v1/org/projects")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,String> createProject(@RequestBody ProjectWorkflow.Draft input,HttpServletRequest request) {
        return workflow.save(sessions.require(request,"org"),sessions.organization(request),null,input);
    }

    @GetMapping("/api/v1/org/projects/{id}/draft")
    ProjectWorkflow.Draft draft(@PathVariable UUID id,HttpServletRequest request) {
        return workflow.draft(sessions.require(request,"org"),sessions.organization(request),id);
    }

    @PostMapping("/api/v1/org/projects/{id}/draft")
    Map<String,String> saveDraft(@PathVariable UUID id,@RequestBody ProjectWorkflow.Draft input,HttpServletRequest request) {
        return workflow.save(sessions.require(request,"org"),sessions.organization(request),id,input);
    }

    @PostMapping("/api/v1/org/projects/{id}/submit")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void submitProject(@PathVariable UUID id,HttpServletRequest request) {
        workflow.submit(sessions.require(request,"org"),sessions.organization(request),id);
    }

    @GetMapping("/api/v1/org/project-updates")
    List<ProjectWorkflow.Update> orgProjectUpdates(HttpServletRequest request) {
        sessions.require(request,"org");
        return workflow.updates(sessions.organization(request));
    }

    @PostMapping("/api/v1/org/projects/{id}/updates")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void submitUpdate(@PathVariable UUID id,@RequestBody ProjectWorkflow.UpdateInput input,HttpServletRequest request) {
        workflow.submitUpdate(sessions.require(request,"org"),sessions.organization(request),id,input);
    }

    @GetMapping("/api/v1/admin/qualifications")
    List<ProjectWorkflow.Qualification> qualifications(HttpServletRequest request) {
        sessions.requireCapability(request,"PROJECT");
        return workflow.qualifications(null);
    }

    @PostMapping("/api/v1/admin/qualifications/{id}/review")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reviewQualification(@PathVariable UUID id,@RequestBody ProjectWorkflow.Review input,HttpServletRequest request) {
        workflow.reviewQualification(sessions.requireCapability(request,"PROJECT_WRITE"),id,input);
    }

    @GetMapping("/api/v1/admin/project-reviews")
    List<ProjectWorkflow.QueueItem> projectReviews(HttpServletRequest request) {
        sessions.requireCapability(request,"PROJECT");
        return workflow.queue();
    }

    @PostMapping("/api/v1/admin/projects/{id}/review")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reviewProject(@PathVariable UUID id,@RequestBody ProjectWorkflow.Review input,HttpServletRequest request) {
        workflow.review(sessions.requireCapability(request,"PROJECT_WRITE"),id,input);
    }

    @PostMapping("/api/v1/admin/projects/{id}/publish")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void publishProject(@PathVariable UUID id,HttpServletRequest request) {
        workflow.publish(sessions.requireCapability(request,"PROJECT_WRITE"),id);
    }

    @PostMapping("/api/v1/admin/projects/{id}/pause")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void pauseProject(@PathVariable UUID id,HttpServletRequest request) {
        workflow.pause(sessions.requireCapability(request,"PROJECT_WRITE"),id);
    }

    @PostMapping("/api/v1/admin/projects/{id}/resume")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resumeProject(@PathVariable UUID id,HttpServletRequest request) {
        workflow.resume(sessions.requireCapability(request,"PROJECT_WRITE"),id);
    }

    @GetMapping("/api/v1/admin/project-updates")
    List<ProjectWorkflow.Update> updates(HttpServletRequest request) {
        sessions.requireCapability(request,"PROJECT");
        return workflow.updates(null);
    }

    @PostMapping("/api/v1/admin/project-updates/{id}/review")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void reviewUpdate(@PathVariable UUID id,@RequestBody ProjectWorkflow.Review input,HttpServletRequest request) {
        workflow.reviewUpdate(sessions.requireCapability(request,"PROJECT_WRITE"),id,input);
    }

    @GetMapping("/api/v1/me/privacy")
    LocalOperations.Privacy privacy(HttpServletRequest request) {
        return operations.privacy(sessions.require(request,"user"));
    }

    @PutMapping("/api/v1/me/privacy")
    LocalOperations.Privacy setPrivacy(@RequestBody LocalOperations.PrivacyInput input,HttpServletRequest request) {
        return operations.setPrivacy(sessions.require(request,"user"),input);
    }

    @GetMapping("/api/v1/me/pig/feeding")
    List<LocalOperations.FeedingHistory> feedHistory(HttpServletRequest request) {
        return operations.feeding(sessions.require(request,"user"));
    }

    @GetMapping("/api/v1/growth-rules")
    HomeService.Rule rules() { return home.currentRule(); }

    @GetMapping("/api/v1/plaza")
    Map<String,Object> plaza() {
        return Map.of("online",operations.online(),"posts",operations.posts(null,false));
    }

    @PostMapping("/api/v1/plaza/enter")
    Map<String,Object> enterPlaza(@RequestBody(required=false) LocalOperations.RiverInput input,HttpServletRequest request) {
        return operations.enter(sessions.require(request,"user"),input);
    }

    @PostMapping("/api/v1/plaza/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void leavePlaza(HttpServletRequest request) { operations.leave(sessions.require(request,"user")); }

    public record ContactSearch(String query) {}

    @PostMapping("/api/v1/plaza/contacts")
    List<LocalOperations.RiverContact> contacts(@RequestBody ContactSearch input,HttpServletRequest request) {
        return operations.contacts(sessions.require(request,"user"),input.query());
    }

    @PostMapping("/api/v1/me/friends/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void addFriend(@PathVariable UUID id,HttpServletRequest request) {
        operations.addFriend(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/me/interactions")
    List<LocalOperations.Interaction> interactions(HttpServletRequest request) {
        return operations.interactions(sessions.require(request,"user"));
    }

    @PostMapping("/api/v1/plaza/posts")
    @ResponseStatus(HttpStatus.CREATED)
    Map<String,String> createPost(@RequestBody LocalOperations.PostInput input,HttpServletRequest request) {
        return operations.post(sessions.require(request,"user"),input);
    }

    @GetMapping("/api/v1/me/posts")
    List<LocalOperations.Post> myPosts(HttpServletRequest request) {
        return operations.posts(sessions.require(request,"user"),false);
    }

    @PostMapping("/api/v1/plaza/posts/{id}/react")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void react(@PathVariable UUID id,HttpServletRequest request) {
        operations.react(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/me/support")
    List<LocalOperations.Report> mySupport(HttpServletRequest request) {
        return operations.reports(sessions.require(request,"user"));
    }

    @PostMapping("/api/v1/me/support")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void report(@RequestBody LocalOperations.ReportInput input,HttpServletRequest request) {
        operations.report(sessions.require(request,"user"),input);
    }

    @GetMapping("/api/v1/me/tickets")
    List<LocalOperations.Ticket> myTickets(HttpServletRequest request) {
        return operations.tickets(sessions.require(request,"user"));
    }

    @PostMapping("/api/v1/me/donations/{id}/ticket")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void requestTicket(@PathVariable UUID id,HttpServletRequest request) {
        operations.requestTicket(sessions.require(request,"user"),id);
    }

    @GetMapping("/api/v1/org/projects/{id}/donors")
    List<LocalOperations.Donor> donors(@PathVariable UUID id,HttpServletRequest request) {
        projects.organizationProject(sessions.require(request,"org"),sessions.organization(request),id);
        return operations.donors(sessions.organization(request),id);
    }

    @GetMapping("/api/v1/admin/content")
    List<LocalOperations.Post> content(HttpServletRequest request) {
        sessions.requireCapability(request,"COMMUNITY");
        return operations.posts(null,true);
    }

    public record CommentInput(String body) {}

    @GetMapping("/api/v1/plaza/posts/{id}/comments")
    List<LocalOperations.LanternComment> comments(@PathVariable UUID id) {
        return operations.comments(id);
    }

    @PostMapping("/api/v1/plaza/posts/{id}/comments")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void comment(@PathVariable UUID id,@RequestBody CommentInput input,HttpServletRequest request) {
        operations.comment(sessions.require(request,"user"),id,input.body());
    }

    @GetMapping("/api/v1/admin/lantern-comments")
    List<LocalOperations.LanternComment> moderationComments(HttpServletRequest request) {
        sessions.requireCapability(request,"COMMUNITY");
        return operations.comments(null);
    }

    @PostMapping("/api/v1/admin/lantern-comments/{id}/hide")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void hideComment(@PathVariable UUID id,HttpServletRequest request) {
        operations.hideComment(sessions.requireCapability(request,"COMMUNITY"),id);
    }

    @PostMapping("/api/v1/admin/content/{id}/review")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void moderate(@PathVariable UUID id,@RequestBody ProjectWorkflow.Review input,HttpServletRequest request) {
        operations.moderate(sessions.requireCapability(request,"COMMUNITY"),id,input);
    }

    @GetMapping("/api/v1/admin/support")
    List<LocalOperations.Report> support(HttpServletRequest request) {
        sessions.requireCapability(request,"COMMUNITY");
        return operations.reports(null);
    }

    @PostMapping("/api/v1/admin/support/{id}/resolve")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void resolve(@PathVariable UUID id,@RequestBody LocalOperations.Resolve input,HttpServletRequest request) {
        operations.resolve(sessions.requireCapability(request,"COMMUNITY"),id,input);
    }

    @GetMapping("/api/v1/admin/ledger")
    List<LocalOperations.Ledger> ledger(HttpServletRequest request) {
        sessions.requireCapability(request,"FINANCE");
        return operations.ledger();
    }

    @GetMapping("/api/v1/admin/reconciliation")
    LocalOperations.Reconciliation reconcile(HttpServletRequest request) {
        sessions.requireCapability(request,"FINANCE");
        return operations.reconcile();
    }

    @PostMapping("/api/v1/admin/donations/{id}/refund")
    @ResponseStatus(HttpStatus.ACCEPTED)
    void financeRefund(@PathVariable UUID id,@RequestHeader("Idempotency-Key") UUID key,
                       @RequestBody AmountInput input,HttpServletRequest request) {
        operations.refund(sessions.requireCapability(request,"FINANCE_WRITE"),id,key,input.amountFen());
    }

    @GetMapping("/api/v1/admin/tickets")
    List<LocalOperations.Ticket> tickets(HttpServletRequest request) {
        sessions.requireCapability(request,"FINANCE");
        return operations.tickets(null);
    }

    @PostMapping("/api/v1/admin/tickets/{id}/state")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void issue(@PathVariable UUID id,@RequestBody StatusInput input,HttpServletRequest request) {
        UUID actor=sessions.requireCapability(request,"FINANCE_WRITE");
        if (!("ISSUED".equals(input.status()) || "VOID".equals(input.status()))) {
            throw ApiException.invalid("TICKET_STATE_INVALID","请选择开具或作废");
        }
        operations.issueTicket(actor,id,"ISSUED".equals(input.status()));
    }

    @GetMapping("/api/v1/admin/users")
    List<LocalOperations.User> users(HttpServletRequest request) {
        sessions.requireCapability(request,"SETTINGS");
        return operations.users();
    }

    @PostMapping("/api/v1/admin/users/{id}/state")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void userStatus(@PathVariable UUID id,@RequestBody StatusInput input,HttpServletRequest request) {
        operations.setUserStatus(sessions.requireCapability(request,"SETTINGS"),id,input.status());
    }

    @PostMapping("/api/v1/admin/growth-rules")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void setGrowth(@RequestBody LocalOperations.GrowthInput input,HttpServletRequest request) {
        operations.setGrowth(sessions.requireCapability(request,"SETTINGS"),input);
    }

    @GetMapping("/api/v1/admin/audit")
    List<LocalOperations.Audit> audit(HttpServletRequest request) {
        sessions.requireCapability(request,"AUDIT");
        return operations.auditLogs();
    }

    @GetMapping("/api/v1/admin/reports/export")
    ResponseEntity<String> export(HttpServletRequest request) {
        UUID actor=sessions.requireCapability(request,"EXPORT");
        StringBuilder csv=new StringBuilder("\uFEFF交易编号,项目,支付金额(分),退款金额(分),净额(分),支付时间\r\n");
        for (var row:operations.ledger()) {
            csv.append(csvField(row.transactionRef())).append(',').append(csvField(row.title())).append(',')
                .append(row.paidFen()).append(',').append(row.refundedFen()).append(',')
                .append(row.netFen()).append(',').append(row.paidAt()).append("\r\n");
        }
        workflow.audit(actor,"DONATION_REPORT_EXPORTED","ledger","EXPORTED");
        return ResponseEntity.ok().contentType(MediaType.parseMediaType("text/csv;charset=UTF-8"))
            .header("Content-Disposition","attachment; filename=charity-ledger.csv").body(csv.toString());
    }

    private String csvField(String value) {
        String text=value.stripLeading();
        if (!text.isEmpty() && "=+-@".indexOf(text.charAt(0))>=0) value="'"+value;
        return "\"" + value.replace("\"","\"\"") + "\"";
    }

    @GetMapping("/api/v1/admin/access")
    LocalSessions.Access access(HttpServletRequest request) { return sessions.access(request); }

    @GetMapping("/api/v1/admin/staff")
    List<LocalSessions.Staff> staff(HttpServletRequest request) {
        sessions.requireCapability(request,"ACCESS");
        return sessions.staff();
    }

    @GetMapping("/api/v1/admin/staff-roster")
    List<LocalAccounts.RosterEntry> staffRoster(HttpServletRequest request) {
        sessions.requireCapability(request,"SETTINGS");
        sessions.account(request);
        return accounts.roster();
    }

    @PostMapping("/api/v1/admin/staff-roster")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void saveStaffRoster(@RequestBody LocalAccounts.RosterInput input,HttpServletRequest request) {
        UUID actor=sessions.requireCapability(request,"SETTINGS");
        sessions.account(request);
        accounts.saveRoster(actor,input);
    }

    @PostMapping("/api/v1/admin/staff-roster/{number}/revoke")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void revokeStaffRoster(@PathVariable String number,HttpServletRequest request) {
        UUID actor=sessions.requireCapability(request,"SETTINGS");
        sessions.account(request);
        accounts.revokeRoster(actor,number);
    }

    @PostMapping("/api/v1/admin/staff/{id}/role")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    void role(@PathVariable UUID id,@RequestBody SessionInput input,HttpServletRequest request) {
        sessions.changeRole(sessions.requireCapability(request,"ACCESS"),id,input.role());
    }

    public record Counts(long projects, long donations, long refunds, long pending, long conflicts, String netFen) {}
    public record Activity(UUID id, String eventRef, String status, OffsetDateTime receivedAt) {}

    @GetMapping("/api/v1/admin/dashboard")
    Counts admin(HttpServletRequest request) {
        sessions.requireCapability(request,"OVERVIEW");
        return db.sql("""
            SELECT (SELECT count(*) FROM project) projects,
                   (SELECT count(*) FROM donation) donations,
                   (SELECT count(*) FROM donation_refund) refunds,
                   (SELECT count(*) FROM outbox_job WHERE status IN ('PENDING','RETRY')) pending,
                   ((SELECT count(*) FROM channel_event WHERE status IN ('FAILED','CONFLICT'))
                     +(SELECT count(*) FROM channel_event_conflict)) conflicts,
                   (SELECT COALESCE(sum(delta_fen),0) FROM finance_entry) net_fen
            """).query(Counts.class).single();
    }

    @GetMapping("/api/v1/admin/channel-events")
    List<Activity> events(HttpServletRequest request) {
        sessions.requireCapability(request,"OVERVIEW");
        return db.sql("""
            SELECT id,event_ref,status,received_at FROM channel_event
            ORDER BY received_at DESC,id DESC LIMIT 30
            """).query(Activity.class).list();
    }
}
