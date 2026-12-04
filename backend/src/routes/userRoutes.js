import { Router } from 'express';
import { PERMISSIONS } from '../config/permissions.js';
import defaultUserController from '../controllers/userController.js';
import {
  requireAuth as defaultRequireAuth,
  requireAnyPermission as defaultRequireAnyPermission,
  requirePermission as defaultRequirePermission
} from '../middleware/auth.js';
import { requireCsrf } from '../middleware/csrf.js';
import { validateRequest } from '../middleware/validate.js';
import {
  createUserSchema,
  listUsersQuerySchema,
  updateUserSchema,
  updateUserStatusSchema,
  uuidParamSchema
} from '../validators/userValidators.js';

export function createUserRoutes({
  userController = defaultUserController,
  requireAuth = defaultRequireAuth,
  requirePermission = defaultRequirePermission,
  requireAnyPermission = defaultRequireAnyPermission
} = {}) {
  const router = Router();

  router.use(requireAuth);

  router.get(
    '/',
    requirePermission(PERMISSIONS.USERS_VIEW),
    validateRequest({ query: listUsersQuerySchema }),
    userController.listUsers
  );

  router.get(
    '/assignable',
    requireAnyPermission([PERMISSIONS.USERS_VIEW, PERMISSIONS.CASES_ASSIGN]),
    userController.listAssignableUsers
  );

  router.get(
    '/:id',
    requirePermission(PERMISSIONS.USERS_VIEW),
    validateRequest({ params: uuidParamSchema }),
    userController.getUserById
  );

  router.post(
    '/',
    requireCsrf,
    requirePermission(PERMISSIONS.USERS_CREATE),
    validateRequest({ body: createUserSchema }),
    userController.createUser
  );

  router.patch(
    '/:id',
    requireCsrf,
    requirePermission(PERMISSIONS.USERS_UPDATE),
    validateRequest({ params: uuidParamSchema, body: updateUserSchema }),
    userController.updateUser
  );

  router.patch(
    '/:id/status',
    requireCsrf,
    requirePermission(PERMISSIONS.USERS_DEACTIVATE),
    validateRequest({ params: uuidParamSchema, body: updateUserStatusSchema }),
    userController.updateUserStatus
  );

  router.delete(
    '/:id',
    requireCsrf,
    requirePermission(PERMISSIONS.USERS_DEACTIVATE),
    validateRequest({ params: uuidParamSchema }),
    userController.deactivateUser
  );

  return router;
}

export default createUserRoutes();
