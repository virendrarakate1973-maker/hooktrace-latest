export const validateBody = (schema) => (req, _res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) {
    return next(result.error);
  }
  req.validatedBody = result.data;
  next();
};
