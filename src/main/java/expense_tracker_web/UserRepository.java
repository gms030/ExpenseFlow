package expense_tracker_web;

import java.sql.PreparedStatement;
import java.sql.Statement;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.support.GeneratedKeyHolder;
import org.springframework.jdbc.support.KeyHolder;
import org.springframework.stereotype.Repository;

@Repository
public class UserRepository {

    private final JdbcTemplate jdbcTemplate;

    public UserRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // Insert a new user and return the generated id
    public int createUser(String fullName, String email, String passwordHash) {

        String sql = "INSERT INTO users (full_name, email, password_hash) VALUES (?, ?, ?)";
        KeyHolder keyHolder = new GeneratedKeyHolder();

        jdbcTemplate.update(connection -> {
            PreparedStatement ps = connection.prepareStatement(sql, Statement.RETURN_GENERATED_KEYS);
            ps.setString(1, fullName);
            ps.setString(2, email);
            ps.setString(3, passwordHash);
            return ps;
        }, keyHolder);

        return keyHolder.getKey().intValue();
    }

    public User findByEmail(String email) {

        String sql = "SELECT id, full_name, email, password_hash FROM users WHERE email = ?";

        List<User> users = jdbcTemplate.query(sql, (rs, rowNum) -> new User(
                rs.getInt("id"),
                rs.getString("full_name"),
                rs.getString("email"),
                rs.getString("password_hash")
        ), email);

        return users.isEmpty() ? null : users.get(0);
    }

    public User findById(int id) {

        String sql = "SELECT id, full_name, email, password_hash FROM users WHERE id = ?";

        List<User> users = jdbcTemplate.query(sql, (rs, rowNum) -> new User(
                rs.getInt("id"),
                rs.getString("full_name"),
                rs.getString("email"),
                rs.getString("password_hash")
        ), id);

        return users.isEmpty() ? null : users.get(0);
    }

    public void updateLastLogin(int id) {
        jdbcTemplate.update("UPDATE users SET last_login = NOW() WHERE id = ?", id);
    }
}
