package cn.charity.donation;

import cn.charity.platform.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Instant;
import java.util.HexFormat;
import java.util.UUID;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import tools.jackson.databind.ObjectMapper;

@Service
@Profile("local & !prod")
public class MockChannel {
    public static final long MAX_FEN = 1_000_000L;
    private final byte[] signingKey;
    private final ObjectMapper mapper;
    private final ChannelInbox inbox;

    public MockChannel(@Value("${charity.mock.signing-key}") String key, ObjectMapper mapper, ChannelInbox inbox) {
        this.signingKey = key.getBytes(StandardCharsets.UTF_8);
        this.mapper = mapper;
        this.inbox = inbox;
    }

    public record Event(String eventRef, String kind, UUID handoffId, String currency, String amountFen) {
        public long amount() {
            if (amountFen == null || !amountFen.matches("[1-9][0-9]{0,6}")) {
                throw ApiException.invalid("AMOUNT_INVALID","金额必须是正整数分");
            }
            long value = Long.parseLong(amountFen);
            if (value > MAX_FEN) throw ApiException.invalid("AMOUNT_INVALID","超出演示金额上限");
            return value;
        }
    }

    public ChannelInbox.Accepted payment(UUID handoff, String amount) {
        return send(new Event("pay-" + handoff,"PAY",handoff,"CNY",amount));
    }

    public ChannelInbox.Accepted refund(UUID handoff, UUID key, String amount) {
        return send(new Event("refund-" + key,"REFUND",handoff,"CNY",amount));
    }

    private ChannelInbox.Accepted send(Event event) {
        byte[] body = mapper.writeValueAsBytes(event);
        String timestamp = Long.toString(Instant.now().getEpochSecond());
        return receive(body,timestamp,HexFormat.of().formatHex(sign(timestamp,body)));
    }

    public ChannelInbox.Accepted receive(byte[] body, String timestamp, String signature) {
        if (body == null || body.length == 0 || body.length > 4096) {
            throw ApiException.invalid("BODY_INVALID","回调正文大小超限");
        }
        if (timestamp == null || !timestamp.matches("[0-9]{10,12}") || signature == null
            || !signature.matches("[a-fA-F0-9]{64}")) throw badSignature();
        long now = Instant.now().getEpochSecond();
        long issued = Long.parseLong(timestamp);
        if (issued < now - 300 || issued > now + 300
            || !MessageDigest.isEqual(sign(timestamp,body),HexFormat.of().parseHex(signature))) {
            throw badSignature();
        }

        Event event;
        try {
            event = mapper.readValue(body,Event.class);
        } catch (RuntimeException error) {
            throw ApiException.invalid("EVENT_INVALID","回调格式无效");
        }
        if (event == null || event.handoffId() == null || !"CNY".equals(event.currency())
            || event.eventRef() == null
            || !("PAY".equals(event.kind()) && event.eventRef().equals("pay-" + event.handoffId())
                || "REFUND".equals(event.kind()) && event.eventRef().matches("refund-[a-f0-9-]{36}"))) {
            throw ApiException.invalid("EVENT_INVALID","事件标识、渠道类型或币种无效");
        }
        event.amount();
        return inbox.accept(event,body);
    }

    private ApiException badSignature() {
        return new ApiException(HttpStatus.UNAUTHORIZED,"SIGNATURE_INVALID","模拟渠道验签失败");
    }

    private byte[] sign(String timestamp, byte[] raw) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(signingKey,"HmacSHA256"));
            mac.update((timestamp + ".").getBytes(StandardCharsets.UTF_8));
            return mac.doFinal(raw);
        } catch (java.security.GeneralSecurityException error) {
            throw new IllegalStateException("Cannot verify mock provider signature",error);
        }
    }
}
