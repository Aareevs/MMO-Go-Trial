package db

import (
	"database/sql"
	"log"

	_ "github.com/lib/pq"
)

var DB *sql.DB

func InitDB(dataSourceName string) {
	var err error
	DB, err = sql.Open("postgres", dataSourceName)
	if err != nil {
		log.Fatalf("Failed to connect to database: %v", err)
	}

	if err = DB.Ping(); err != nil {
		log.Printf("Warning: Database ping failed (expected if no local DB): %v", err)
	} else {
		log.Println("Connected to PostgreSQL")
		createTables()
	}
}

func createTables() {
	query := `
	CREATE TABLE IF NOT EXISTS users (
		id SERIAL PRIMARY KEY,
		username VARCHAR(50) UNIQUE NOT NULL,
		created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
	);
	`
	_, err := DB.Exec(query)
	if err != nil {
		log.Fatalf("Failed to create tables: %v", err)
	}
}

func CreateUser(username string) (int, error) {
	var id int
	err := DB.QueryRow("INSERT INTO users (username) VALUES ($1) RETURNING id", username).Scan(&id)
	return id, err
}

func GetUser(username string) (int, error) {
	var id int
	err := DB.QueryRow("SELECT id FROM users WHERE username = $1", username).Scan(&id)
	return id, err
}
