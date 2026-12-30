package app.gymquest.tracker;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.Signature;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;

/** RSA-3072 signature over the big-endian build timestamp and exact HTML bytes. */
final class SignedPage {
    private static final int SIGNATURE_SIZE = 384;
    private static final int HEADER = SIGNATURE_SIZE + Long.BYTES;
    final byte[] bytes;
    final long revision;

    SignedPage(InputStream source, String publicKey, long minimum) throws IOException {
        ByteArrayOutputStream buffer = new ByteArrayOutputStream();
        byte[] block = new byte[16384];
        int count;
        while ((count = source.read(block)) != -1) {
            if (buffer.size() + count > 12 * 1024 * 1024) throw new IOException("Update too large");
            buffer.write(block, 0, count);
        }
        bytes = buffer.toByteArray();
        if (bytes.length <= HEADER) throw new IOException("Incomplete update");
        try {
            Signature verifier = Signature.getInstance("SHA256withRSA");
            verifier.initVerify(KeyFactory.getInstance("RSA").generatePublic(
                    new X509EncodedKeySpec(Base64.getDecoder().decode(publicKey))));
            verifier.update(bytes, SIGNATURE_SIZE, bytes.length - SIGNATURE_SIZE);
            if (!verifier.verify(bytes, 0, SIGNATURE_SIZE)) throw new IOException("Invalid update signature");
        } catch (GeneralSecurityException | IllegalArgumentException badSignature) {
            throw new IOException("Cannot verify update", badSignature);
        }
        revision = ByteBuffer.wrap(bytes, SIGNATURE_SIZE, Long.BYTES).getLong();
        if (revision < minimum) throw new IOException("Older update");
    }

    InputStream html() {
        return new ByteArrayInputStream(bytes, HEADER, bytes.length - HEADER);
    }
}
