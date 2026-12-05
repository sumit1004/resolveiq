import defaultAuthService from '../services/authService.js';
import { sendSuccess } from '../utils/apiResponse.js';
import { clearAuthCookies, setAuthCookies } from '../utils/cookies.js';

export function createAuthController(authService = defaultAuthService) {
  return {
    async login(req, res, next) {
      try {
        const { email, password } = req.body;
        const result = await authService.login({ email, password });

        setAuthCookies(res, {
          sessionToken: result.session.sessionToken,
          csrfToken: result.session.csrfToken
        });

        return sendSuccess(res, {
          statusCode: 200,
          message: 'Login successful',
          data: {
            user: result.user,
            permissions: result.permissions,
            expiresAt: result.session.expiresAt
          }
        });
      } catch (error) {
        return next(error);
      }
    },

    async logout(req, res, next) {
      try {
        await authService.logout(req.session?.id);
        clearAuthCookies(res);

        return sendSuccess(res, {
          statusCode: 200,
          message: 'Logged out successfully'
        });
      } catch (error) {
        return next(error);
      }
    },

    async me(req, res) {
      return sendSuccess(res, {
        statusCode: 200,
        message: 'Authenticated user retrieved',
        data: {
          user: req.user,
          permissions: req.user.permissions,
          expiresAt: req.session?.expiresAt
        }
      });
    },

    async session(req, res) {
      const authenticated = Boolean(req.user);
      return sendSuccess(res, {
        statusCode: 200,
        message: authenticated ? 'Active session retrieved' : 'No active session',
        data: {
          authenticated,
          user: req.user || null,
          permissions: req.user?.permissions || [],
          expiresAt: req.session?.expiresAt || null
        }
      });
    },

    async changePassword(req, res, next) {
      try {
        const { currentPassword, newPassword } = req.body;
        await authService.changePassword({
          userId: req.user.id,
          currentSessionId: req.session.id,
          currentPassword,
          newPassword
        });

        return sendSuccess(res, {
          statusCode: 200,
          message: 'Password updated successfully'
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createAuthController();
