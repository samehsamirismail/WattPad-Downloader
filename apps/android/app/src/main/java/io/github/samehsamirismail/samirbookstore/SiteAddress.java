package io.github.samehsamirismail.samirbookstore;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.Locale;

/** Decides which addresses the app opens. */
final class SiteAddress {
    private SiteAddress() {}

    /** Returns the origin of what was typed, or null. Plain HTTP is only for a local network, because it sends passwords unprotected. */
    static String parse(String typed) {
        String text = typed.trim();
        if (!text.contains("://")) text = (isLocal(text.split("[:/]", 2)[0]) ? "http://" : "https://") + text;
        String origin = origin(text);
        if (origin == null) return null;
        return origin.startsWith("https://") || isLocal(URI.create(origin).getHost()) ? origin : null;
    }

    /** Scheme, host and port in one spelling, or null if this is not a web address. */
    static String origin(String url) {
        try {
            URI uri = new URI(url);
            if (uri.getScheme() == null || uri.getHost() == null || uri.getUserInfo() != null) return null;
            String scheme = uri.getScheme().toLowerCase(Locale.ROOT);
            if (!scheme.equals("https") && !scheme.equals("http")) return null;
            int port = uri.getPort() == (scheme.equals("https") ? 443 : 80) ? -1 : uri.getPort();
            return scheme + "://" + uri.getHost().toLowerCase(Locale.ROOT) + (port == -1 ? "" : ":" + port);
        } catch (URISyntaxException e) {
            return null;
        }
    }

    private static boolean isLocal(String host) {
        String n = "(25[0-5]|2[0-4]\\d|1?\\d?\\d)";
        return host.equalsIgnoreCase("localhost")
                || host.matches("(127|10)\\." + n + "\\." + n + "\\." + n)
                || host.matches("192\\.168\\." + n + "\\." + n)
                || host.matches("172\\.(1[6-9]|2\\d|3[01])\\." + n + "\\." + n);
    }
}
