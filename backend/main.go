package main

import (
	"log"
	"mmo-lite/db"
	"mmo-lite/game"
	"mmo-lite/ws"
	"net/http"
	"os"
)

func main() {
	// Initialize Database
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://user:password@localhost:5432/mmo?sslmode=disable"
	}
	db.InitDB(dsn)

	// Initialize Game State
	gameState := game.NewGameState()
	go gameState.RunLoop()

	// Initialize WebSocket Hub
	hub := ws.NewHub(gameState)
	go hub.Run()

	http.HandleFunc("/ws", func(w http.ResponseWriter, r *http.Request) {
		ws.ServeWs(hub, w, r)
	})

	log.Println("Server starting on :8080")
	err := http.ListenAndServe(":8080", nil)
	if err != nil {
		log.Fatal("ListenAndServe: ", err)
	}
}
