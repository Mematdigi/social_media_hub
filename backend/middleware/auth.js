const jwt = require('jsonwebtoken');
const User = require('../models/User');

const { jwtSecret } = require('../config/secrets');

const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ detail: 'No token provided' });
    }
    
    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, jwtSecret(), { algorithms: ['HS256'] });
    
    const user = await User.findOne({ id: decoded.user_id }).select('-password -trustedDevices -_id -__v').lean();
    
    if (!user) {
      return res.status(401).json({ detail: 'User not found' });
    }
    
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ detail: 'Token has expired' });
    }
    return res.status(401).json({ detail: 'Invalid token' });
  }
};

module.exports = authMiddleware;
