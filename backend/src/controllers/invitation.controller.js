import * as invitationService from "../services/invitation.service.js";

export const createInvitation = async (req, res, next) => {
  try {
    const invitation = await invitationService.createInvitation(
      req.params.projectId,
      req.body,
      req.user
    );
    res.status(201).json({ status: "success", data: invitation });
  } catch (error) {
    next(error);
  }
};

export const getProjectInvitations = async (req, res, next) => {
  try {
    const invitations = await invitationService.getProjectInvitations(req.params.projectId);
    res.status(200).json({ status: "success", data: invitations });
  } catch (error) {
    next(error);
  }
};

export const getMyInvitations = async (req, res, next) => {
  try {
    const invitations = await invitationService.getUserInvitations(req.user._id);
    res.status(200).json({ status: "success", data: invitations });
  } catch (error) {
    next(error);
  }
};

export const acceptInvitation = async (req, res, next) => {
  try {
    const invitation = await invitationService.respondToInvitation(
      req.params.invitationId,
      "ACCEPT",
      req.user
    );
    res.status(200).json({ status: "success", data: invitation });
  } catch (error) {
    next(error);
  }
};

export const rejectInvitation = async (req, res, next) => {
  try {
    const invitation = await invitationService.respondToInvitation(
      req.params.invitationId,
      "REJECT",
      req.user
    );
    res.status(200).json({ status: "success", data: invitation });
  } catch (error) {
    next(error);
  }
};

export const cancelInvitation = async (req, res, next) => {
  try {
    const invitation = await invitationService.cancelInvitation(
      req.params.invitationId,
      req.user
    );
    res.status(200).json({ status: "success", data: invitation });
  } catch (error) {
    next(error);
  }
};

