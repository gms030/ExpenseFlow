package expense_tracker_web;

import org.springframework.web.context.request.WebRequest;
import org.springframework.web.context.request.WebRequestInterceptor;
import org.springframework.ui.ModelMap;

/**
 * Runs before every /api/expenses call. If nobody is logged in
 * (no userId in the session) it stops the request with HTTP 401.
 */
public class AuthInterceptor implements WebRequestInterceptor {

    @Override
    public void preHandle(WebRequest request) {
        Object userId = request.getAttribute(AuthController.USER_ID, WebRequest.SCOPE_SESSION);
        if (userId == null) {
            throw new UnauthorizedException();
        }
    }

    @Override
    public void postHandle(WebRequest request, ModelMap model) { }

    @Override
    public void afterCompletion(WebRequest request, Exception ex) { }
}
