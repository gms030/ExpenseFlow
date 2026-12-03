# ExpenseFlow – Personal Expense Tracker

ExpenseFlow is a personal expense management web application built using Java Spring Boot, MySQL, HTML, CSS, and JavaScript.

It helps users record, manage, and monitor their daily expenses through a simple dashboard with transaction tracking and spending reports.

## Features

- User registration and login
- Secure logout and session management
- Add, edit, and delete expenses
- Categorize expenses
- Record expense dates
- View transaction history
- Search and filter expenses
- Dashboard with total spending and transaction summaries
- Monthly expense reports
- Spending analysis by category
- Light and dark themes

## Technologies Used

**Backend**
- Java
- Spring Boot
- JDBC / JdbcTemplate
- Maven

**Frontend**
- HTML
- CSS
- JavaScript

**Database**
- MySQL

**Tools**
- Visual Studio Code
- MySQL Workbench
- Git and GitHub

## Project Structure

```text
expense-tracker-web/
├── src/
│   ├── main/
│   │   ├── java/
│   │   └── resources/
│   │       └── static/
│   └── test/
├── docs/
├── pom.xml
├── mvnw
├── mvnw.cmd
└── README.md
```

## Local Installation

1. Clone the repository:

```bash
git clone YOUR_GITHUB_REPOSITORY_URL
```

2. Open the project in Visual Studio Code.

3. Create a MySQL database named `expense_tracker`.

4. Configure the following environment variables:

```text
DB_URL=jdbc:mysql://localhost:3306/expense_tracker
DB_USERNAME=root
DB_PASSWORD=your_local_password
```

5. Run the application:

```bash
./mvnw spring-boot:run
```

On Windows PowerShell:

```powershell
.\mvnw.cmd spring-boot:run
```

6. Open:

```text
http://localhost:8080/
```

## Testing

Manual testing documentation will be maintained in:

```text
docs/testing/
```

## Future Improvements

- Public cloud deployment
- Automated testing
- API testing with Postman
- Improved reports and analytics

## Author

Developed as a personal Java Spring Boot project to practice backend development, database integration, frontend development, and software testing.
