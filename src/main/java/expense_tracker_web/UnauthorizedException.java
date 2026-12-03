package expense_tracker_web;

public class UnauthorizedException extends RuntimeException {
    public UnauthorizedException() {
        super("Please log in.");
    }
}
