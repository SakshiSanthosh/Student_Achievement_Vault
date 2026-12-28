'use strict';

const teamService = require('../services/teamService');
const { validateCreateTeam } = require('../validators/teamValidator');
const { successResponse, errorResponse } = require('../utils/response');

const teamController = {
  /**
   * POST /api/v1/teams
   * Body: { team_name, member_ids: [userId, ...] }
   */
  async createTeam(req, res, next) {
    try {
      const validationErrors = validateCreateTeam(req.body || {});
      if (validationErrors.length > 0) {
        return errorResponse(res, validationErrors.join(' '), 400);
      }
      const { team_name, member_ids } = req.body;
      const result = await teamService.createTeam(
        { teamName: team_name.trim(), memberIds: member_ids || [] },
        req.user
      );
      successResponse(res, result, 'Team created successfully.', 201);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/teams/my
   */
  async getMyTeams(req, res, next) {
    try {
      const data = await teamService.getUserTeams(req.user.user_id);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },

  /**
   * GET /api/v1/teams/:id
   */
  async getTeamDetails(req, res, next) {
    try {
      const teamId = Number(req.params.id);
      if (!teamId || isNaN(teamId)) {
        return errorResponse(res, 'Invalid team ID.', 400);
      }
      const data = await teamService.getTeamDetails(teamId, req.user);
      successResponse(res, data);
    } catch (err) {
      next(err);
    }
  },
};

module.exports = teamController;
