
package expense_tracker_web;

import java.time.LocalDate; 

public class Expense {

    private Integer id;
    private String name;
    private String category;
    private double amount;
    private LocalDate expenseDate;

    public Expense() {
    }

    public Expense(Integer id, String name, String category, double amount, LocalDate expenseDate) {
        this.id = id;
        this.name = name;
        this.category = category;
        this.amount = amount;
        this.expenseDate = expenseDate;
    }

    public Integer  getId() {
        return id;
    }

    public void setId(Integer id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public double getAmount() {
        return amount;
    }

    public void setAmount(double amount) {
        this.amount = amount;
    }

    public LocalDate getExpenseDate(){
        return expenseDate;
    }

    public void setExpenseDate(LocalDate expenseDate){
        this.expenseDate = expenseDate;
    }
}
