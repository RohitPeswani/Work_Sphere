import * as roleRequestService from "../services/roleRequest.service.js";

export const createRoleRequest = async (req, res, next) => {
  try {
    const request = await roleRequestService.createRoleRequest(
      req.params.projectId,
      req.body,
      req.user
    );
    res.status(201).json({ status: "success", data: request });
  } catch (error) {
    next(error);
  }
};

export const createGlobalRoleRequest = async (req, res, next) => {
  try {
    const request = await roleRequestService.createGlobalRoleRequest(req.body, req.user);
    res.status(201).json({ status: "success", data: request });
  } catch (error) {
    next(error);
  }
};

export const getProjectRoleRequests = async (req, res, next) => {
  try {
    const requests = await roleRequestService.getProjectRoleRequests(req.params.projectId);
    res.status(200).json({ status: "success", data: requests });
  } catch (error) {
    next(error);
  }
};

export const getGlobalRoleRequests = async (req, res, next) => {
  try {
    const requests = await roleRequestService.getGlobalRoleRequests();
    res.status(200).json({ status: "success", data: requests });
  } catch (error) {
    next(error);
  }
};

export const getMyRoleRequests = async (req, res, next) => {
  try {
    const requests = await roleRequestService.getUserRoleRequests(req.user._id);
    res.status(200).json({ status: "success", data: requests });
  } catch (error) {
    next(error);
  }
};

export const acceptRoleRequest = async (req, res, next) => {
  try {
    const request = await roleRequestService.respondToRoleRequest(
      req.params.requestId,
      "ACCEPT",
      req.user
    );
    res.status(200).json({ status: "success", data: request });
  } catch (error) {
    next(error);
  }
};

export const rejectRoleRequest = async (req, res, next) => {
  try {
    const request = await roleRequestService.respondToRoleRequest(
      req.params.requestId,
      "REJECT",
      req.user
    );
    res.status(200).json({ status: "success", data: request });
  } catch (error) {
    next(error);
  }
};

export const cancelRoleRequest = async (req, res, next) => {
  try {
    const request = await roleRequestService.cancelRoleRequest(
      req.params.requestId,
      req.user
    );
    res.status(200).json({ status: "success", data: request });
  } catch (error) {
    next(error);
  }
};

