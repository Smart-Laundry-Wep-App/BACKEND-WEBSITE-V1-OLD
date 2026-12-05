/**
 * Helper response formatters
 * Konsisten menyertakan `success` (bool), `status` ("success" | "error"), `message`, dan `data`.
 */

export const successResponse = (
  res,
  data = null,
  message = "Success",
  statusCode = 200,
  extra = null
) => {
  const payload = {
    success: true,
    status: "success",
    message,
    data,
  };
  if (extra && typeof extra === "object") {
    Object.assign(payload, extra);
  }
  return res.status(statusCode).json(payload);
};

export const errorResponse = (
  res,
  message = "Internal Server Error",
  statusCode = 500,
  errors = null,
  field = null
) => {
  const payload = {
    success: false,
    status: "error",
    message,
  };
  if (field) {
    payload.field = field;
  }
  if (errors) {
    payload.errors = errors;
  }
  return res.status(statusCode).json(payload);
};
