package cn.charity.platform;

import cn.charity.project.ProjectWorkflow;
import java.io.IOException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

@Service
@Profile("local & !prod")
public class StageMusic {
    private final JdbcClient db;
    public StageMusic(JdbcClient db) { this.db=db; }

    public record Track(String id,String title,String mimeType) {}
    public record Audio(String mimeType,byte[] audio) {}
    public record Recording(String id,String showTitle,String musicTitle,OffsetDateTime endsAt) {}

    public List<Recording> archive(UUID requestedShow) {
        return db.sql("""
            SELECT s.project_id id,v.title show_title,t.title music_title,s.ends_at
            FROM fundraising_show s JOIN stage_track t ON t.id=s.track_id
            JOIN project p ON p.id=s.project_id AND p.fundraise_status<>'PAUSED'
            JOIN project_version v ON v.project_id=p.id AND v.revision=p.published_revision
            WHERE s.ends_at<=NOW(6)
            ORDER BY (s.project_id=:requested) DESC,s.ends_at DESC,s.project_id LIMIT 50
            """).param("requested",requestedShow==null?"":requestedShow.toString()).query(Recording.class).list();
    }

    public List<Track> current() {
        return db.sql("""
            SELECT t.id,t.title,t.mime_type FROM stage_music_preference p JOIN stage_track t ON t.id=p.track_id WHERE p.id=1
            """).query(Track.class).list();
    }

    @Transactional
    public Track choose(String title,MultipartFile file) throws IOException {
        title=ProjectWorkflow.required(title,90,"曲名");
        if(file.getSize()<12 || file.getSize()>8*1024*1024)
            throw ApiException.invalid("STAGE_AUDIO_SIZE","请选择不超过 8 MB 的音频");
        byte[] bytes=file.getBytes();
        String mime=mediaType(bytes);
        String id=UUID.randomUUID().toString();
        db.sql("INSERT INTO stage_track(id,title,mime_type,audio) VALUES(:id,:title,:mime,:audio)")
            .param("id",id).param("title",title).param("mime",mime).param("audio",bytes).update();
        db.sql("UPDATE stage_music_preference SET track_id=:id WHERE id=1").param("id",id).update();
        return new Track(id,title,mime);
    }

    public void reset() {
        db.sql("UPDATE stage_music_preference SET track_id=NULL WHERE id=1").update();
    }

    public Audio audio(UUID show) {
        return db.sql("""
            SELECT t.mime_type,t.audio FROM fundraising_show s JOIN stage_track t ON t.id=s.track_id
            JOIN project p ON p.id=s.project_id AND p.published_revision IS NOT NULL
            WHERE s.project_id=:show AND
              (s.ends_at>NOW(6)-INTERVAL 1 DAY OR p.fundraise_status<>'PAUSED')
            """).param("show",show.toString()).query(Audio.class).optional().orElseThrow(ApiException::missing);
    }

    private static String mediaType(byte[] b) {
        if(matches(b,0,"RIFF") && matches(b,8,"WAVE"))return "audio/wav";
        if(matches(b,0,"OggS"))return "audio/ogg";
        if(matches(b,0,"ID3") || ((b[0]&255)==255 && (b[1]&224)==224 && (b[1]&6)!=0))
            return "audio/mpeg";
        throw ApiException.invalid("STAGE_AUDIO_FORMAT","请选择有效的 MP3、WAV 或 Ogg 音频");
    }

    private static boolean matches(byte[] bytes,int offset,String expected) {
        for(int i=0;i<expected.length();i++) if(bytes[offset+i]!=expected.charAt(i))return false;
        return true;
    }
}
