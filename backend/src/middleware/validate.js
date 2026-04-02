const { z } = require("zod");

const emailSchema = z.string().email();

const registerSchema = z.object({
  email: emailSchema,
  password: z.string().min(12).max(128)
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1),
  deviceFingerprint: z.string().min(8).max(255).optional()
});

const tokenSchema = z.object({
  token: z.string().min(10)
});

const mfaCodeSchema = z.object({
  code: z.string().regex(/^[0-9]{6}$/),
  tempToken: z.string().optional(),
  backupCode: z.string().optional()
});

const resetSchema = z.object({
  token: z.string().min(10),
  newPassword: z.string().min(12).max(128)
});

function validateBody(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: "Invalid payload", details: result.error.issues });
    }
    req.body = result.data;
    return next();
  };
}

module.exports = {
  validateBody,
  schemas: {
    registerSchema,
    loginSchema,
    tokenSchema,
    mfaCodeSchema,
    resetSchema
  }
};
