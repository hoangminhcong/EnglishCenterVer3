package englishcenter.common.normalization;

import java.util.Locale;
import java.util.regex.Pattern;

public final class ContactNormalizer {

    private static final Pattern PHONE_SEPARATORS = Pattern.compile("[\\s.()-]+", Pattern.UNICODE_CHARACTER_CLASS);

    private ContactNormalizer() {}

    /** Comparison key for usernames and email addresses, including legacy identifiers. */
    public static String identifierKey(String value) {
        return value == null ? null : value.strip().toLowerCase(Locale.ROOT);
    }

    /** Canonical local representation used for CRM duplicate checks. */
    public static String vietnamesePhone(String value) {
        if (value == null) {
            return null;
        }
        String phone = PHONE_SEPARATORS.matcher(value).replaceAll("");
        if (phone.startsWith("+84")) {
            return "0" + phone.substring(3);
        }
        if (phone.startsWith("84") && phone.length() == 11) {
            return "0" + phone.substring(2);
        }
        return phone;
    }
}
