package app.gymquest.tracker;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;

public class SignedPageTest {
    static void reject(byte[] data, String key, long minimum) throws Exception {
        try {
            new SignedPage(new ByteArrayInputStream(data), key, minimum);
            throw new AssertionError("Accepted invalid update");
        } catch (IOException expected) { }
    }

    public static void main(String[] args) throws Exception {
        String key = Files.readString(Path.of("scripts/mobile-public.txt")).trim();
        byte[] data = Files.readAllBytes(Path.of("dist/mobile.gq"));
        byte[] html = Files.readAllBytes(Path.of("dist/mobile.html"));
        SignedPage page = new SignedPage(new ByteArrayInputStream(data), key, 0);
        if (!Arrays.equals(page.html().readAllBytes(), html)) throw new AssertionError("Different content");
        reject(data, key, page.revision + 1);
        reject(html, key, 0);
        reject(Arrays.copyOf(data, 300), key, 0);
        for (int offset : new int[] {0, 384, data.length - 1}) {
            data[offset] ^= 1;
            reject(data, key, 0);
            data[offset] ^= 1;
        }
        System.out.println("Verified page, rejected unsigned, truncated, changed and older updates");
    }
}
