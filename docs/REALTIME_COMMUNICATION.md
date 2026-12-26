# RELAX — Real-Time Communication

`RoomConnectionManager` (`backend/app/modules/social/realtime.py`) manages authenticated WebSocket channels per listening room (`/api/v1/social/ws/rooms/{room_id}`), cleaning up disconnected sockets automatically.
