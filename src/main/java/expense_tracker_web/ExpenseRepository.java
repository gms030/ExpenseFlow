
package expense_tracker_web;

import java.sql.Date;
import java.util.List;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** All SQL for the expenses table. Every query is filtered by user_id. */
@Repository
public class ExpenseRepository {

    private final JdbcTemplate jdbcTemplate;

    public ExpenseRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    // Converts one database row into an Expense object
    private final RowMapper<Expense> mapper = (rs, rowNum) -> {
        Date date = rs.getDate("expense_date");   // column may be NULL in old rows
        return new Expense(
                rs.getInt("id"),
                rs.getString("name"),
                rs.getString("category"),
                rs.getDouble("amount"),
                date == null ? null : date.toLocalDate()
        );
    };

    // Add expense
    public void addExpense(Expense expense, int userId) {

        String sql = "INSERT INTO expenses (name, category, amount, expense_date, user_id) VALUES (?, ?, ?, ?, ?)";

        jdbcTemplate.update(
                sql,
                expense.getName().trim(),
                expense.getCategory().trim(),
                expense.getAmount(),
                Date.valueOf(expense.getExpenseDate()),
                userId
        );
    }

    // Get all expenses of this user
    public List<Expense> getAllExpenses(int userId) {

        String sql = "SELECT * FROM expenses WHERE user_id = ? ORDER BY id DESC";

        return jdbcTemplate.query(sql, mapper, userId);
    }

    // Get total expenses of this user
    public double getTotalExpenses(int userId) {

        String sql = "SELECT COALESCE(SUM(amount), 0) FROM expenses WHERE user_id = ?";

        Double total = jdbcTemplate.queryForObject(sql, Double.class, userId);

        return total == null ? 0 : total;
    }

    // Delete expense (only if it belongs to this user)
    public int deleteExpense(int id, int userId) {

        String sql = "DELETE FROM expenses WHERE id = ? AND user_id = ?";

        return jdbcTemplate.update(sql, id, userId);
    }

    // Update expense (only if it belongs to this user)
    public int updateExpense(Expense expense, int userId) {

        String sql = "UPDATE expenses SET name = ?, category = ?, amount = ?, expense_date = ? "
                   + "WHERE id = ? AND user_id = ?";

        return jdbcTemplate.update(
                sql,
                expense.getName().trim(),
                expense.getCategory().trim(),
                expense.getAmount(),
                Date.valueOf(expense.getExpenseDate()),
                expense.getId(),
                userId
        );
    }

    // Search by category
    public List<Expense> searchByCategory(String category, int userId) {

        String sql = "SELECT * FROM expenses WHERE LOWER(category) = LOWER(?) AND user_id = ? ORDER BY id DESC";

        return jdbcTemplate.query(sql, mapper, category, userId);
    }
}
