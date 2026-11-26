package cn.charity.platform;

import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@Configuration
@Profile("local & !prod")
public class PreviewPages implements WebMvcConfigurer {
    @Override
    public void addViewControllers(ViewControllerRegistry pages) {
        pages.addViewController("/channel").setViewName("forward:/index.html");
        pages.addRedirectViewController("/org","/org/");
        pages.addRedirectViewController("/admin","/admin/");
        pages.addViewController("/org/").setViewName("forward:/org/index.html");
        pages.addViewController("/admin/").setViewName("forward:/admin/index.html");
    }
}
