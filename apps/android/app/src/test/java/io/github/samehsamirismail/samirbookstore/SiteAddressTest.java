package io.github.samehsamirismail.samirbookstore;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class SiteAddressTest {
    @Test public void acceptsHttpsAndTheHomeNetwork() {
        assertEquals("https://app.example.com", SiteAddress.parse(" https://App.Example.com:443/library?x=1 "));
        assertEquals("https://app.example.com", SiteAddress.parse("app.example.com"));
        assertEquals("http://192.168.1.20:3000", SiteAddress.parse("192.168.1.20:3000"));
        assertEquals("http://10.0.2.2:3000", SiteAddress.parse("http://10.0.2.2:3000/"));
        assertEquals("http://172.16.0.1", SiteAddress.parse("http://172.16.0.1"));
    }

    @Test public void refusesPlainHttpElsewhereAndOtherText() {
        for (String bad : new String[] {
                "http://example.com", "http://192.168.1.20.example.com", "http://10.example.com", "http://172.32.0.1",
                "http://192.168.1.20@example.com", "http://192.168.1.999", "javascript://x", "file:///sdcard/x", "two words", "" })
            assertNull(bad, SiteAddress.parse(bad));
    }
}
