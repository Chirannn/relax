from collections import defaultdict

from fastapi import WebSocket, WebSocketDisconnect


class RoomConnectionManager:
    def __init__(self) -> None:
        self._rooms: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, room_id: str, websocket: WebSocket) -> None:
        await websocket.accept()
        self._rooms[room_id].add(websocket)

    def disconnect(self, room_id: str, websocket: WebSocket) -> None:
        conns = self._rooms.get(room_id)
        if not conns:
            return
        conns.discard(websocket)
        if not conns:
            self._rooms.pop(room_id, None)

    async def broadcast_room(self, room_id: str, payload: dict[str, object]) -> None:
        conns = list(self._rooms.get(room_id, ()))
        for ws in conns:
            try:
                await ws.send_json(payload)
            except (WebSocketDisconnect, RuntimeError):
                self.disconnect(room_id, ws)


room_ws_manager = RoomConnectionManager()
