package expense_tracker_web;

import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

/**
 * Register / login / logout / current user.
 * Login state is kept in the server-side HttpSession (the browser only holds
 * a random session cookie, never the password or user id).
 */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    public static final String USER_ID = "userId";

    private static final Pattern EMAIL =
            Pattern.compile("^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$");

    // Used to keep login timing similar when the email does not exist
    private static final String DUMMY_HASH = PasswordUtil.hash("not-a-real-password");

    private final UserRepository users;

    public AuthController(UserRepository users) {
        this.users = users;
    }

    // ---------- Register ----------
    @PostMapping("/register")
    public ResponseEntity<?> register(@RequestBody Map<String, String> body) {

        String name = clean(body.get("name"));
        String email = clean(body.get("email")).toLowerCase();
        String password = body.get("password") == null ? "" : body.get("password");

        if (name.isEmpty() || name.length() > 100) {
            return error(HttpStatus.BAD_REQUEST, "Please enter your name.");
        }
        if (!EMAIL.matcher(email).matches() || email.length() > 150) {
            return error(HttpStatus.BAD_REQUEST, "Please enter a valid email address.");
        }
        if (password.length() < 6 || password.length() > 100) {
            return error(HttpStatus.BAD_REQUEST, "Password must be at least 6 characters.");
        }
        if (users.findByEmail(email) != null) {
            return error(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        int id;
        try {
            id = users.createUser(name, email, PasswordUtil.hash(password));
        } catch (DuplicateKeyException e) {
            return error(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        startSession(id);
        return ResponseEntity.ok(Map.of("id", id, "name", name, "email", email));
    }

    // ---------- Login ----------
    @PostMapping("/login")
    public ResponseEntity<?> login(@RequestBody Map<String, String> body) {

        String email = clean(body.get("email")).toLowerCase();
        String password = body.get("password") == null ? "" : body.get("password");

        User user = users.findByEmail(email);

        boolean ok;
        if (user != null) {
            ok = PasswordUtil.verify(password, user.getPasswordHash());
        } else {
            PasswordUtil.verify(password, DUMMY_HASH);   // same work, result ignored
            ok = false;
        }

        if (!ok) {
            return error(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        users.updateLastLogin(user.getId());
        startSession(user.getId());

        return ResponseEntity.ok(Map.of(
                "id", user.getId(), "name", user.getFullName(), "email", user.getEmail()));
    }

    // ---------- Logout ----------
    @PostMapping("/logout")
    public Map<String, String> logout() {
        var session = attributes().getRequest().getSession(false);
        if (session != null) {
            session.invalidate();          // server forgets the login completely
        }
        return Map.of("message", "Logged out");
    }

    // ---------- Who am I? ----------
    @GetMapping("/me")
    public ResponseEntity<?> me() {

        var session = attributes().getRequest().getSession(false);
        Object id = session == null ? null : session.getAttribute(USER_ID);

        User user = id == null ? null : users.findById((Integer) id);
        if (user == null) {
            return error(HttpStatus.UNAUTHORIZED, "Not logged in.");
        }

        return ResponseEntity.ok(Map.of(
                "id", user.getId(), "name", user.getFullName(), "email", user.getEmail()));
    }

    // ---------- helpers ----------
    // "var" is used so this compiles on both Spring Boot 2 (javax) and Boot 3 (jakarta)
    private static ServletRequestAttributes attributes() {
        return (ServletRequestAttributes) RequestContextHolder.currentRequestAttributes();
    }

    private void startSession(int userId) {
        var request = attributes().getRequest();
        var old = request.getSession(false);
        if (old != null) {
            old.invalidate();              // prevents session-fixation attacks
        }
        request.getSession(true).setAttribute(USER_ID, userId);
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim();
    }

    private static ResponseEntity<Map<String, String>> error(HttpStatus status, String message) {
        return ResponseEntity.status(status).body(Map.of("message", message));
    }
}
