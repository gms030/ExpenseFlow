
package expense_tracker_web;

import java.util.List;

import org.springframework.web.bind.annotation.*;

/**
 * Every method receives the logged-in user's id from the session, so a user
 * can only ever see or change their OWN expenses.
 * (The AuthInterceptor already guarantees that a user is logged in.)
 */
@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseRepository repository;

    public ExpenseController(ExpenseRepository repository) {
        this.repository = repository;
    }

    // View expenses
    @GetMapping
    public List<Expense> getAllExpenses(@SessionAttribute(AuthController.USER_ID) Integer userId) {
        return repository.getAllExpenses(userId);
    }

    // Total expenses
    @GetMapping("/total")
    public double getTotalExpenses(@SessionAttribute(AuthController.USER_ID) Integer userId) {
        return repository.getTotalExpenses(userId);
    }

    // Delete expense
    @DeleteMapping("/{id}")
    public String deleteExpense(@PathVariable int id,
                                @SessionAttribute(AuthController.USER_ID) Integer userId) {

        int rows = repository.deleteExpense(id, userId);

        return rows > 0 ? "Expense deleted successfully!" : "Expense not found!";
    }

    // Add expense
    @PostMapping
    public String addExpense(@RequestBody Expense expense,
                             @SessionAttribute(AuthController.USER_ID) Integer userId) {

        validate(expense);

        repository.addExpense(expense, userId);

        return "Expense added successfully!";
    }

    // Update expense
    @PutMapping("/{id}")
    public String updateExpense(@PathVariable int id,
                                @RequestBody Expense expense,
                                @SessionAttribute(AuthController.USER_ID) Integer userId) {

        validate(expense);

        expense.setId(id);

        int rows = repository.updateExpense(expense, userId);

        return rows > 0 ? "Expense updated successfully!" : "Expense not found!";
    }

    // Search by category
    @GetMapping("/search")
    public List<Expense> searchByCategory(@RequestParam String category,
                                          @SessionAttribute(AuthController.USER_ID) Integer userId) {
        return repository.searchByCategory(category, userId);
    }

    private void validate(Expense expense) {
        if (expense.getName() == null || expense.getName().isBlank()
                || expense.getCategory() == null || expense.getCategory().isBlank()
                || expense.getAmount() <= 0
                || expense.getExpenseDate() == null) {

            throw new IllegalArgumentException("Invalid expense details");
        }
    }
}
