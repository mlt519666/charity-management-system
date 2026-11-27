package cn.charity.platform;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.net.InetAddress;
import java.util.UUID;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
@Profile("local & !prod")
public class LocalRequestFilter extends OncePerRequestFilter {
    private final boolean containerPreview;
    private final String lanHost;

    public LocalRequestFilter(@Value("${charity.preview.container:false}") boolean containerPreview,
                             @Value("${charity.preview.lan-host:}") String lanHost) {
        this.containerPreview = containerPreview;
        this.lanHost = lanHost;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
        throws ServletException, IOException {
        String requestId = UUID.randomUUID().toString();
        request.setAttribute("requestId", requestId);
        response.setHeader("X-Request-Id", requestId);
        response.setHeader("Cache-Control", "no-store");
        String host = request.getHeader("Host");
        String origin = request.getHeader("Origin");
        boolean localHost = host != null && host.matches("(?i)(localhost|127\\.0\\.0\\.1)(:[0-9]{1,5})?");
        localHost = localHost || (containerPreview && !lanHost.isBlank() && host != null
            && host.matches(java.util.regex.Pattern.quote(lanHost) + "(:[0-9]{1,5})?"));
        boolean trustedOrigin = origin == null || origin.equalsIgnoreCase("http://" + host)
            || origin.matches("(?i)http://(localhost|127\\.0\\.0\\.1):517[345]");
        InetAddress remote = InetAddress.getByName(request.getRemoteAddr());
        boolean localPeer = remote.isLoopbackAddress() || (containerPreview && remote.isSiteLocalAddress());
        if (!localPeer || !localHost || !trustedOrigin) {
            response.setStatus(403);
            response.setContentType("application/json");
            response.getWriter().write("{\"code\":\"LOCAL_ONLY\",\"message\":\"Local origin required\",\"requestId\":\""
                + requestId + "\",\"retryable\":false}");
            return;
        }
        chain.doFilter(request, response);
    }
}
