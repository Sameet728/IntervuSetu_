const jwt = require("jsonwebtoken");
const User = require("../models/User");

const protect = async (req, res, next) => {
  let token;

  if (req.headers.authorization?.startsWith("Bearer ")) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token || token === "null" || token === "undefined") {
    return res.status(401).json({ success: false, message: "Not authorized. No token provided." });
  }

  if (!process.env.JWT_SECRET) {
    return res.status(500).json({ success: false, message: "Authentication service configuration error." });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Must be a candidate/user token (has id, not orgId, and not organization role)
    if (!decoded.id || decoded.orgId || decoded.role === "organization") {
      return res.status(401).json({ success: false, message: "Invalid token type." });
    }

    const user = await User.findById(decoded.id).select("-password -__v");

    if (!user || !user.isActive) {
      return res.status(401).json({ success: false, message: "User not found or deactivated." });
    }

    req.user = user;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Invalid or expired token." });
  }
};

module.exports = { protect };
