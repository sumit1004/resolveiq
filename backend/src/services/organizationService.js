import crypto from 'node:crypto';
import defaultPool from '../config/database.js';
import { ORG_ROLES, VALID_ORG_ROLES } from '../config/plans.js';
import { hashToken } from '../utils/cookies.js';
import { AppError } from '../utils/apiResponse.js';
import defaultEntitlementService from './entitlementService.js';
import defaultEmailService from './emailService.js';

function assertOrgAdminRole(orgRole) {
  if (orgRole !== ORG_ROLES.ORG_OWNER && orgRole !== ORG_ROLES.ORG_ADMIN) {
    throw new AppError('Organization admin or owner role required', {
      statusCode: 403,
      code: 'ORG_ADMIN_REQUIRED'
    });
  }
}

export function createOrganizationService(
  db = defaultPool,
  entitlementService = defaultEntitlementService,
  emailService = defaultEmailService
) {
  return {
    async listUserOrganizations(userId) {
      const [rows] = await db.query(
        `SELECT o.id, o.name, o.slug, o.industry, o.company_size, o.country, o.timezone,
                o.status, o.plan_tier, m.role AS org_role, m.status AS membership_status
         FROM organization_memberships m
         INNER JOIN organizations o ON o.id = m.organization_id
         WHERE m.user_id = ? AND m.status = 'active'
         ORDER BY o.created_at ASC`,
        [userId]
      );
      return rows;
    },

    async createOrganization(payload, actorUser) {
      const orgId = crypto.randomUUID();
      const subId = crypto.randomUUID();
      const memId = crypto.randomUUID();
      const slug =
        payload.slug ||
        `${String(payload.name || 'org')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')}-${orgId.slice(0, 6)}`;

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(
          `INSERT INTO organizations (id, name, slug, industry, company_size, country, timezone, status, plan_tier, settings_json)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', 'starter', ?)`,
          [
            orgId,
            payload.name,
            slug,
            payload.industry ?? null,
            payload.company_size ?? null,
            payload.country || 'India',
            payload.timezone || 'Asia/Kolkata',
            JSON.stringify(payload.settings_json || { defaultReportFormat: '8d_standard' })
          ]
        );
        await connection.query(
          `INSERT INTO organization_subscriptions (id, organization_id, plan_tier, status, provider, current_period_start, current_period_end)
           VALUES (?, ?, 'starter', 'trialing', 'manual', CURRENT_TIMESTAMP(3), DATE_ADD(CURRENT_TIMESTAMP(3), INTERVAL 14 DAY))`,
          [subId, orgId]
        );
        await connection.query(
          `INSERT INTO organization_memberships (id, organization_id, user_id, role, status, invited_by)
           VALUES (?, ?, ?, 'org_owner', 'active', ?)`,
          [memId, orgId, actorUser.id, actorUser.id]
        );
        await connection.commit();
        return this.getOrganization(orgId);
      } catch (error) {
        await connection.rollback();
        if (error?.code === 'ER_DUP_ENTRY') {
          throw new AppError('Organization slug already exists', {
            statusCode: 409,
            code: 'ORG_SLUG_CONFLICT'
          });
        }
        throw error;
      } finally {
        connection.release();
      }
    },

    async getOrganization(organizationId) {
      const [rows] = await db.query('SELECT * FROM organizations WHERE id = ? LIMIT 1', [
        organizationId
      ]);
      if (!rows[0]) {
        throw new AppError('Organization not found', {
          statusCode: 404,
          code: 'ORGANIZATION_NOT_FOUND'
        });
      }
      return rows[0];
    },

    async updateOrganization(organizationId, payload, actorOrgRole) {
      assertOrgAdminRole(actorOrgRole);
      const existing = await this.getOrganization(organizationId);
      const nextSettings =
        payload.settings_json !== undefined ? payload.settings_json : existing.settings_json;

      await db.query(
        `UPDATE organizations
         SET name = ?, industry = ?, company_size = ?, timezone = ?, settings_json = ?
         WHERE id = ?`,
        [
          payload.name ?? existing.name,
          payload.industry !== undefined ? payload.industry : existing.industry,
          payload.company_size !== undefined ? payload.company_size : existing.company_size,
          payload.timezone ?? existing.timezone,
          typeof nextSettings === 'string' ? nextSettings : JSON.stringify(nextSettings || {}),
          organizationId
        ]
      );
      return this.getOrganization(organizationId);
    },

    async listMembers(organizationId) {
      const [rows] = await db.query(
        `SELECT m.id, m.organization_id, m.user_id, m.role, m.status, m.created_at,
                u.full_name, u.email
         FROM organization_memberships m
         INNER JOIN users u ON u.id = m.user_id
         WHERE m.organization_id = ? AND m.status != 'removed'
         ORDER BY m.created_at ASC`,
        [organizationId]
      );
      return rows;
    },

    async inviteMember(organizationId, { email, role }, actorUser, actorOrgRole) {
      assertOrgAdminRole(actorOrgRole);
      if (!VALID_ORG_ROLES.includes(role)) {
        throw new AppError('Invalid organization role', { statusCode: 400, code: 'INVALID_ROLE' });
      }
      if (role === ORG_ROLES.ORG_OWNER && actorOrgRole !== ORG_ROLES.ORG_OWNER) {
        throw new AppError('Only organization owners can invite another owner', {
          statusCode: 403,
          code: 'ROLE_ESCALATION_DENIED'
        });
      }

      await entitlementService.assertEntitlement({ organizationId, metric: 'activeUsers', delta: 1 });

      const rawToken = crypto.randomBytes(32).toString('hex');
      const tokenHash = hashToken(rawToken);
      const inviteId = crypto.randomUUID();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 23)
        .replace('T', ' ');

      const normalizedEmail = email.toLowerCase().trim();
      await db.query(
        `INSERT INTO organization_invitations (id, organization_id, email, role, token_hash, status, invited_by, expires_at)
         VALUES (?, ?, ?, ?, ?, 'pending', ?, ?)`,
        [inviteId, organizationId, normalizedEmail, role, tokenHash, actorUser.id, expiresAt]
      );

      let emailDeliveryStatus = 'manual_delivery_required';
      if (emailService?.isConfigured?.()) {
        let orgName = 'ResolveIQ Organization';
        try {
          const [orgRows] = await db.query('SELECT name FROM organizations WHERE id = ? LIMIT 1', [
            organizationId
          ]);
          if (orgRows[0]?.name) {
            orgName = orgRows[0].name;
          }
        } catch {
          // Fallback to generic org name
        }

        const emailResult = await emailService.sendInvitationEmail({
          to: normalizedEmail,
          organizationName: orgName,
          inviterName: actorUser.full_name || actorUser.email,
          role,
          inviteToken: rawToken
        });
        if (emailResult?.sent) {
          emailDeliveryStatus = 'sent';
        }
      }

      return {
        invitation: {
          id: inviteId,
          organization_id: organizationId,
          email: normalizedEmail,
          role,
          status: 'pending',
          expires_at: expiresAt
        },
        manualInviteToken: rawToken,
        emailDeliveryStatus
      };
    },

    async listInvitations(organizationId) {
      const [rows] = await db.query(
        `SELECT id, organization_id, email, role, status, invited_by, expires_at, accepted_at, created_at
         FROM organization_invitations
         WHERE organization_id = ?
         ORDER BY created_at DESC`,
        [organizationId]
      );
      return rows;
    },

    async revokeInvitation(organizationId, invitationId, actorOrgRole) {
      assertOrgAdminRole(actorOrgRole);
      const [res] = await db.query(
        `UPDATE organization_invitations
         SET status = 'revoked'
         WHERE id = ? AND organization_id = ? AND status = 'pending'`,
        [invitationId, organizationId]
      );
      if (res.affectedRows === 0) {
        throw new AppError('Pending invitation not found', {
          statusCode: 404,
          code: 'INVITATION_NOT_FOUND'
        });
      }
      return { revoked: true };
    },

    async acceptInvitation({ token, user }) {
      const tokenHash = hashToken(token);
      const [rows] = await db.query(
        `SELECT * FROM organization_invitations WHERE token_hash = ? LIMIT 1`,
        [tokenHash]
      );
      const invite = rows[0];
      if (!invite || invite.status !== 'pending') {
        throw new AppError('Invalid or already used invitation', {
          statusCode: 400,
          code: 'INVITATION_INVALID'
        });
      }
      if (new Date(invite.expires_at).getTime() < Date.now()) {
        await db.query(`UPDATE organization_invitations SET status = 'expired' WHERE id = ?`, [
          invite.id
        ]);
        throw new AppError('Invitation has expired', {
          statusCode: 400,
          code: 'INVITATION_EXPIRED'
        });
      }
      if (invite.email.toLowerCase() !== String(user.email || '').toLowerCase()) {
        throw new AppError('Invitation email does not match authenticated account', {
          statusCode: 403,
          code: 'INVITATION_EMAIL_MISMATCH'
        });
      }

      const connection = await db.getConnection();
      try {
        await connection.beginTransaction();
        await connection.query(
          `INSERT INTO organization_memberships (id, organization_id, user_id, role, status, invited_by)
           VALUES (?, ?, ?, ?, 'active', ?)
           ON DUPLICATE KEY UPDATE role = VALUES(role), status = 'active'`,
          [crypto.randomUUID(), invite.organization_id, user.id, invite.role, invite.invited_by]
        );
        await connection.query(
          `UPDATE organization_invitations SET status = 'accepted', accepted_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
          [invite.id]
        );
        await connection.commit();
        return { organizationId: invite.organization_id, role: invite.role };
      } catch (err) {
        await connection.rollback();
        throw err;
      } finally {
        connection.release();
      }
    },

    async updateMemberRole(organizationId, targetUserId, nextRole, actorOrgRole) {
      assertOrgAdminRole(actorOrgRole);
      if (!VALID_ORG_ROLES.includes(nextRole)) {
        throw new AppError('Invalid role', { statusCode: 400, code: 'INVALID_ROLE' });
      }
      if (nextRole === ORG_ROLES.ORG_OWNER && actorOrgRole !== ORG_ROLES.ORG_OWNER) {
        throw new AppError('Only owners can assign owner role', {
          statusCode: 403,
          code: 'ROLE_ESCALATION_DENIED'
        });
      }
      const [res] = await db.query(
        `UPDATE organization_memberships SET role = ? WHERE organization_id = ? AND user_id = ? AND status = 'active'`,
        [nextRole, organizationId, targetUserId]
      );
      if (res.affectedRows === 0) {
        throw new AppError('Member not found', { statusCode: 404, code: 'MEMBER_NOT_FOUND' });
      }
      return { updated: true };
    },

    async removeMember(organizationId, targetUserId, actorOrgRole) {
      assertOrgAdminRole(actorOrgRole);
      const [owners] = await db.query(
        `SELECT user_id FROM organization_memberships WHERE organization_id = ? AND role = 'org_owner' AND status = 'active'`,
        [organizationId]
      );
      if (owners.length <= 1 && owners[0]?.user_id === targetUserId) {
        throw new AppError('Cannot remove the last active organization owner', {
          statusCode: 400,
          code: 'LAST_OWNER_PROTECTED'
        });
      }
      const [res] = await db.query(
        `UPDATE organization_memberships SET status = 'removed' WHERE organization_id = ? AND user_id = ?`,
        [organizationId, targetUserId]
      );
      if (res.affectedRows === 0) {
        throw new AppError('Member not found', { statusCode: 404, code: 'MEMBER_NOT_FOUND' });
      }
      return { removed: true };
    },

    async setOrganizationStatus(organizationId, status, actorUser) {
      if (actorUser.role !== 'admin') {
        throw new AppError('Platform admin required', { statusCode: 403, code: 'FORBIDDEN' });
      }
      if (!['active', 'suspended', 'closed'].includes(status)) {
        throw new AppError('Invalid organization status', {
          statusCode: 400,
          code: 'INVALID_ORG_STATUS'
        });
      }
      await db.query(`UPDATE organizations SET status = ? WHERE id = ?`, [status, organizationId]);
      return this.getOrganization(organizationId);
    },

    async listAllOrganizationsPlatform(actorUser) {
      if (actorUser.role !== 'admin') {
        throw new AppError('Platform admin required', { statusCode: 403, code: 'FORBIDDEN' });
      }
      // Platform admin sees metadata & subscription status only, never customer evidence/documents
      const [rows] = await db.query(
        `SELECT o.id, o.name, o.slug, o.status, o.plan_tier, o.country, o.created_at,
                s.status AS subscription_status,
                (SELECT COUNT(*) FROM organization_memberships m WHERE m.organization_id = o.id AND m.status = 'active') AS active_members,
                (SELECT COUNT(*) FROM cases c WHERE c.organization_id = o.id) AS total_cases
         FROM organizations o
         LEFT JOIN organization_subscriptions s ON s.organization_id = o.id
         ORDER BY o.created_at DESC`
      );
      return rows;
    },

    async exportOrganizationMetadata(organizationId) {
      const org = await this.getOrganization(organizationId);
      const [cases] = await db.query(
        `SELECT id, case_number, part_number, batch_number, severity, status, created_at
         FROM cases WHERE organization_id = ? ORDER BY created_at DESC`,
        [organizationId]
      );
      return {
        exportedAt: new Date().toISOString(),
        organization: {
          id: org.id,
          name: org.name,
          slug: org.slug,
          plan_tier: org.plan_tier,
          status: org.status
        },
        casesCount: cases.length,
        cases
      };
    }
  };
}

export default createOrganizationService();
