import { Server as HttpServer } from 'http';
import { Server as SocketIOServer, Socket } from 'socket.io';
import { readSession, verifyAccessToken } from '../utils/jwt';
import { env } from '../config/env';
import { Notification, NotificationType } from '../models/Notification';
import { User } from '../models/User';

let io: SocketIOServer;

export const initSocket = (httpServer: HttpServer): SocketIOServer => {
  io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 16384,
    allowRequest: (req, callback) => callback(null,
      (env.NODE_ENV !== 'production' || req.headers['x-forwarded-proto'] === 'https') &&
      (req.headers.origin === env.CLIENT_URL ||
      (!req.headers.origin && req.headers['sec-fetch-site'] === 'same-origin'))),
    cors: {
      origin: env.CLIENT_URL,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    try {
      const payload = verifyAccessToken(readSession(socket.handshake.headers.cookie) || '');
      const user = await User.findById(payload.id).select('role isActive sessionVersion +verifiedAt +demoAccount');
      if (!user?.isActive || !payload.exp ||
          (env.NODE_ENV === 'production' && (!user.verifiedAt || user.demoAccount ||
            (['authority','admin'].includes(user.role) && !payload.mfa))) || (payload.sessionVersion ?? 0) !== (user.sessionVersion ?? 0) ||
          (socket.handshake.auth.account && socket.handshake.auth.account !== String(user._id))) return next(new Error('Unauthorized'));
      socket.data.version = payload.sessionVersion ?? 0;
      socket.data.expires = payload.exp * 1000;
      socket.data.userId = user._id.toString();
      socket.data.role = user.role;
      next();
    } catch { next(new Error('Unauthorized')); }
  });
  io.on('connection', (socket: Socket) => {
    if (env.NODE_ENV === 'production') {
      const refresh = setInterval(async () => {
        try {
          const active = await User.exists({ _id: socket.data.userId, role: socket.data.role,
            sessionVersion: socket.data.version, isActive: true });
          if (!active) socket.disconnect(true);
        } catch { socket.disconnect(true); }
      }, 15000);
      socket.once('disconnect', () => clearInterval(refresh));
    }

    socket.join('authenticated');
    socket.join(`user:${socket.data.userId}`);
    socket.join(`role:${socket.data.role}`);

    const expiry = setTimeout(() => socket.disconnect(true), Math.min(2147483647, Math.max(0, socket.data.expires - Date.now())));
    socket.once('disconnect', () => clearTimeout(expiry));

  });

  console.log('✅ Socket.IO initialized');
  return io;
};

export const getIO = (): SocketIOServer | null => {
  return io || null;
};

/**
 * Helper to dispatch notification in DB & push via Socket.IO real-time event.
 */
export const dispatchNotification = async (options: {
  recipientId: string;
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
}) => {
  try {
    const notification = await Notification.create({
      recipient: options.recipientId,
      title: options.title,
      message: options.message,
      type: options.type,
      link: options.link || '',
    });

    const activeIo = getIO();
    if (activeIo && env.NODE_ENV === 'production') {
      // Production sockets only carry invalidations. Fetch through authenticated HTTP.
      activeIo.to('user:' + options.recipientId).emit('data_changed');
    } else if (activeIo) {
      activeIo.to(`user:${options.recipientId}`).emit('notification', {
        id: notification._id.toString(),
        recipient: options.recipientId,
        title: notification.title,
        message: notification.message,
        type: notification.type,
        link: notification.link,
        isRead: notification.isRead,
        createdAt: notification.createdAt,
      });
    }
    return notification;
  } catch (err) {
    console.error('Notification delivery failed');
  }
};

/**
 * Dispatch notification to all users matching specified roles (e.g. authority, admin).
 */
export const dispatchNotificationToRoles = async (options: {
  roles: ('authority' | 'admin' | 'citizen' | 'volunteer')[];
  title: string;
  message: string;
  type: NotificationType;
  link?: string;
}) => {
  try {
    const users = await User.find({ role: { $in: options.roles }, isActive: true }).select('_id');
    const promises = users.map((u) =>
      dispatchNotification({
        recipientId: u._id.toString(),
        title: options.title,
        message: options.message,
        type: options.type,
        link: options.link,
      }),
    );
    await Promise.all(promises);
  } catch (err) {
    console.error('Role notification delivery failed');
  }
};
