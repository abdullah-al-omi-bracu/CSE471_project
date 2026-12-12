-- LexGuard schema. Run: mysql -u root -p lexguard < database/schema.sql

CREATE TABLE users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(160) NOT NULL UNIQUE,
  phone VARCHAR(30),
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user','consultant','admin') NOT NULL DEFAULT 'user',
  alert_sms TINYINT DEFAULT 1,
  alert_email TINYINT DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE consultant_profiles (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  expertise VARCHAR(255),
  license_number VARCHAR(80),
  document_url VARCHAR(500),
  status ENUM('pending','approved','rejected') DEFAULT 'pending',
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE forms (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  entity_type ENUM('LLC','C-Corp','Sole Proprietorship'),
  answers JSON,
  status ENUM('draft','signed') DEFAULT 'draft',
  file_url VARCHAR(500),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE signed_documents (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  sha256_hash CHAR(64) NOT NULL,
  signed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE filing_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  consultant_id INT,
  document_id INT NOT NULL,
  status ENUM('Submitted','Filed','Rejected','Confirmed') DEFAULT 'Submitted',
  reason TEXT,
  receipt_url VARCHAR(500),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (document_id) REFERENCES signed_documents(id)
);

CREATE TABLE contracts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  title VARCHAR(200),
  verified_by_counsel TINYINT DEFAULT 0,
  verification_code VARCHAR(40),
  verified_by INT,
  verified_at DATETIME,
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE clauses (
  id INT AUTO_INCREMENT PRIMARY KEY,
  contract_id INT NOT NULL,
  title VARCHAR(200),
  type VARCHAR(60),
  original_text TEXT,
  plain_text TEXT,
  risk_level ENUM('Low','Medium','High'),
  risk_reason TEXT,
  FOREIGN KEY (contract_id) REFERENCES contracts(id)
);

CREATE TABLE deadlines (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(200) NOT NULL,
  type VARCHAR(60),
  due_date DATE NOT NULL,
  status ENUM('Pending','Completed') DEFAULT 'Pending',
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE alerts (
  id INT AUTO_INCREMENT PRIMARY KEY,
  deadline_id INT NOT NULL,
  days_before INT NOT NULL,
  channel ENUM('sms','email') NOT NULL,
  sent_at DATETIME,
  FOREIGN KEY (deadline_id) REFERENCES deadlines(id)
);

CREATE TABLE payments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  provider ENUM('SSLCommerz','bKash') NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  status ENUM('pending','paid','failed','cancelled') DEFAULT 'pending',
  transaction_id VARCHAR(120),
  FOREIGN KEY (user_id) REFERENCES users(id)
);

CREATE TABLE audit_requests (
  id INT AUTO_INCREMENT PRIMARY KEY,
  clause_id INT NOT NULL,
  user_id INT NOT NULL,
  consultant_id INT,
  payment_id INT,
  status ENUM('Pending','Under Review','Requires Clarification','Approved') DEFAULT 'Pending',
  note TEXT,
  FOREIGN KEY (clause_id) REFERENCES clauses(id),
  FOREIGN KEY (user_id) REFERENCES users(id)
);
