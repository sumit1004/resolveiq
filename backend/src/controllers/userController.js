import defaultUserService from '../services/userService.js';
import { sendSuccess } from '../utils/apiResponse.js';

export function createUserController(userService = defaultUserService) {
  return {
    async listUsers(req, res, next) {
      try {
        const users = await userService.listUsers(req.query);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Users retrieved',
          data: { users }
        });
      } catch (error) {
        return next(error);
      }
    },

    async listAssignableUsers(_req, res, next) {
      try {
        const users = await userService.listAssignableUsers();
        return sendSuccess(res, {
          statusCode: 200,
          message: 'Assignable users retrieved',
          data: { users }
        });
      } catch (error) {
        return next(error);
      }
    },

    async getUserById(req, res, next) {
      try {
        const user = await userService.getUserById(req.params.id);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'User retrieved',
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    },

    async createUser(req, res, next) {
      try {
        const user = await userService.createUser(req.body);
        return sendSuccess(res, {
          statusCode: 201,
          message: 'User created successfully',
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    },

    async updateUser(req, res, next) {
      try {
        const user = await userService.updateUser(req.params.id, req.body, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'User updated successfully',
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    },

    async updateUserStatus(req, res, next) {
      try {
        const user = await userService.updateUserStatus(req.params.id, req.body.status, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: `User status updated to ${user.status}`,
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    },

    async deactivateUser(req, res, next) {
      try {
        const user = await userService.deactivateUser(req.params.id, req.user);
        return sendSuccess(res, {
          statusCode: 200,
          message: 'User deactivated safely',
          data: { user }
        });
      } catch (error) {
        return next(error);
      }
    }
  };
}

export default createUserController();
