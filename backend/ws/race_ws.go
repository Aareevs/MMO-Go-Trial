package ws

import (
	"encoding/json"
	"log"
	"mmo-lite/game"
	"net/http"
	"time"

	"github.com/gorilla/websocket"
)

type RaceClientMessage struct {
	Type  string `json:"type"`
	Left  bool   `json:"left"`
	Right bool   `json:"right"`
	Jump  bool   `json:"jump"`
}

type RaceHub struct {
	clients    map[*websocket.Conn]string
	register   chan struct{ conn *websocket.Conn; id string; username string }
	unregister chan *websocket.Conn
	gameState  *game.RaceState
}

func NewRaceHub(state *game.RaceState) *RaceHub {
	return &RaceHub{
		clients:    make(map[*websocket.Conn]string),
		register:   make(chan struct{ conn *websocket.Conn; id string; username string }),
		unregister: make(chan *websocket.Conn),
		gameState:  state,
	}
}

func (h *RaceHub) Run() {
	ticker := time.NewTicker(time.Second / 60)
	defer ticker.Stop()

	for {
		select {
		case req := <-h.register:
			h.clients[req.conn] = req.id
			h.gameState.AddPlayer(req.id, req.username)
		case conn := <-h.unregister:
			if id, ok := h.clients[conn]; ok {
				h.gameState.RemovePlayer(id)
				delete(h.clients, conn)
				conn.Close()
			}
		case <-ticker.C:
			snapshot := h.gameState.GetSnapshot()
			msg, _ := json.Marshal(snapshot)
			for conn := range h.clients {
				conn.SetWriteDeadline(time.Now().Add(writeWait))
				err := conn.WriteMessage(websocket.TextMessage, msg)
				if err != nil {
					conn.Close()
				}
			}
		}
	}
}

func ServeRaceWs(hub *RaceHub, w http.ResponseWriter, r *http.Request) {
	conn, err := upgrader.Upgrade(w, r, nil)
	if err != nil {
		log.Println(err)
		return
	}

	id := r.URL.Query().Get("id")
	if id == "" {
		id = "anon_" + time.Now().Format("150405")
	}

	hub.register <- struct {
		conn     *websocket.Conn
		id       string
		username string
	}{conn, id, id}

	// Read pump inline for simplicity
	go func() {
		defer func() {
			hub.unregister <- conn
		}()
		conn.SetReadLimit(maxMessageSize)
		conn.SetReadDeadline(time.Now().Add(pongWait))
		conn.SetPongHandler(func(string) error { conn.SetReadDeadline(time.Now().Add(pongWait)); return nil })

		for {
			_, message, err := conn.ReadMessage()
			if err != nil {
				break
			}
			var msg RaceClientMessage
			if err := json.Unmarshal(message, &msg); err == nil {
				if msg.Type == "race_input" {
					hub.gameState.Input(id, msg.Left, msg.Right, msg.Jump)
				} else if msg.Type == "race_restart" {
					hub.gameState.RestartPlayer(id)
				}
			}
		}
	}()
}
