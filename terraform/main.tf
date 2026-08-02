# terraform/main.tf - Domain+ AWS Altyapı Yapılandırması

terraform {
  required_version = ">= 1.0"
  
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
  }
  
  backend "local" {
    path = "terraform.tfstate"
  }
}

provider "aws" {
  region = var.aws_region
  
  default_tags {
    tags = {
      Project     = "DomainPlus"
      Environment = var.environment
      ManagedBy   = "Terraform"
    }
  }
}

# ==================== VPC AĞ YAPILANDIRMASI ====================

resource "aws_vpc" "main" {
  cidr_block           = var.vpc_cidr
  enable_dns_hostnames = true
  enable_dns_support   = true
  
  tags = {
    Name = "domain-plus-vpc"
  }
}

resource "aws_subnet" "public" {
  count                   = 2
  vpc_id                  = aws_vpc.main.id
  cidr_block             = var.public_subnet_cidrs[count.index]
  availability_zone       = var.availability_zones[count.index]
  map_public_ip_on_launch = true
  
  tags = {
    Name = "domain-plus-public-${count.index + 1}"
  }
}

resource "aws_subnet" "private" {
  count             = 2
  vpc_id            = aws_vpc.main.id
  cidr_block        = var.private_subnet_cidrs[count.index]
  availability_zone = var.availability_zones[count.index]
  
  tags = {
    Name = "domain-plus-private-${count.index + 1}"
  }
}

resource "aws_internet_gateway" "main" {
  vpc_id = aws_vpc.main.id
  
  tags = {
    Name = "domain-plus-igw"
  }
}

resource "aws_route_table" "public" {
  vpc_id = aws_vpc.main.id
  
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.main.id
  }
  
  tags = {
    Name = "domain-plus-public-rt"
  }
}

resource "aws_route_table_association" "public" {
  count          = 2
  subnet_id      = aws_subnet.public[count.index].id
  route_table_id = aws_route_table.public.id
}

# ==================== GÜVENLİK GRUPLARI ====================

resource "aws_security_group" "pttp" {
  name        = "domain-plus-pttp"
  description = "PTTP Protocol Security Group"
  vpc_id      = aws_vpc.main.id
  
  ingress {
    description = "PTTP TCP"
    from_port   = 2600
    to_port     = 2600
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "ZRRPS UDP"
    from_port   = 2601
    to_port     = 2601
    protocol    = "udp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "PHTTPS TLS"
    from_port   = 2602
    to_port     = 2602
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "P2P TCP"
    from_port   = 2700
    to_port     = 2700
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "P2P UDP"
    from_port   = 2701
    to_port     = 2701
    protocol    = "udp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  tags = {
    Name = "domain-plus-pttp-sg"
  }
}

resource "aws_security_group" "web" {
  name        = "domain-plus-web"
  description = "Web Server Security Group"
  vpc_id      = aws_vpc.main.id
  
  ingress {
    description = "HTTP"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "HTTPS"
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  ingress {
    description = "Web Admin"
    from_port   = 8080
    to_port     = 8080
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  tags = {
    Name = "domain-plus-web-sg"
  }
}

resource "aws_security_group" "database" {
  name        = "domain-plus-db"
  description = "Database Security Group"
  vpc_id      = aws_vpc.main.id
  
  ingress {
    description = "PostgreSQL"
    from_port   = 5432
    to_port     = 5432
    protocol    = "tcp"
    security_groups = [aws_security_group.web.id]
  }
  
  ingress {
    description = "Redis"
    from_port   = 6379
    to_port     = 6379
    protocol    = "tcp"
    security_groups = [aws_security_group.web.id]
  }
  
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
  
  tags = {
    Name = "domain-plus-db-sg"
  }
}

# ==================== EC2 INSTANCE - DOMAIN+ SERVER ====================

resource "aws_instance" "domain_plus_server" {
  ami           = var.ami_id
  instance_type = var.instance_type
  
  subnet_id              = aws_subnet.public[0].id
  vpc_security_group_ids = [
    aws_security_group.pttp.id,
    aws_security_group.web.id
  ]
  
  user_data = <<-EOF
              #!/bin/bash
              apt-get update
              apt-get install -y docker.io docker-compose nginx
              
              # Domain+ kurulumu
              mkdir -p /opt/domain-plus
              cd /opt/domain-plus
              
              # Port izinleri
              ufw allow 2600/tcp
              ufw allow 2601/udp
              ufw allow 2602/tcp
              ufw allow 2700/tcp
              ufw allow 2701/udp
              ufw allow 8080/tcp
              ufw allow 80/tcp
              ufw allow 443/tcp
              
              echo "Domain+ hazır!"
              EOF
  
  tags = {
    Name = "domain-plus-server"
    Role = "Primary"
  }
}

resource "aws_instance" "domain_plus_backup" {
  ami           = var.ami_id
  instance_type = var.instance_type
  
  subnet_id              = aws_subnet.public[1].id
  vpc_security_group_ids = [
    aws_security_group.pttp.id,
    aws_security_group.web.id
  ]
  
  tags = {
    Name = "domain-plus-server-backup"
    Role = "Backup"
  }
}

# ==================== ELASTIC IP ====================

resource "aws_eip" "server" {
  instance = aws_instance.domain_plus_server.id
  domain   = "vpc"
  
  tags = {
    Name = "domain-plus-eip"
  }
}

# ==================== ELASTIC LOAD BALANCER ====================

resource "aws_lb" "main" {
  name               = "domain-plus-lb"
  internal           = false
  load_balancer_type = "application"
  security_groups    = [aws_security_group.web.id]
  subnets            = aws_subnet.public[*].id
  
  enable_deletion_protection = false
  
  tags = {
    Name = "domain-plus-alb"
  }
}

resource "aws_lb_target_group" "pttp" {
  name     = "domain-plus-pttp-tg"
  port     = 2600
  protocol = "TCP"
  vpc_id   = aws_vpc.main.id
  
  health_check {
    enabled             = true
    healthy_threshold   = 2
    interval            = 30
    protocol            = "TCP"
    timeout             = 5
    unhealthy_threshold = 2
  }
  
  tags = {
    Name = "domain-plus-pttp-tg"
  }
}

resource "aws_lb_target_group" "web" {
  name     = "domain-plus-web-tg"
  port     = 8080
  protocol = "HTTP"
  vpc_id   = aws_vpc.main.id
  
  health_check {
    enabled             = true
    path                = "/health"
    healthy_threshold   = 2
    interval            = 30
    matcher             = "200"
    protocol            = "HTTP"
    timeout             = 5
    unhealthy_threshold = 2
  }
  
  tags = {
    Name = "domain-plus-web-tg"
  }
}

resource "aws_lb_listener" "pttp" {
  load_balancer_arn = aws_lb.main.arn
  port             = "2600"
  protocol         = "TCP"
  
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.pttp.arn
  }
}

resource "aws_lb_listener" "web" {
  load_balancer_arn = aws_lb.main.arn
  port             = "80"
  protocol         = "HTTP"
  
  default_action {
    type             = "forward"
    target_group_arn = aws_lb_target_group.web.arn
  }
}

resource "aws_lb_target_group_attachment" "server" {
  target_group_arn = aws_lb_target_group.pttp.arn
  target_id        = aws_instance.domain_plus_server.id
  port             = 2600
}

resource "aws_lb_target_group_attachment" "server_web" {
  target_group_arn = aws_lb_target_group.web.arn
  target_id        = aws_instance.domain_plus_server.id
  port             = 8080
}

# ==================== DYNAMODB TABLE (Global Registry) ====================

resource "aws_dynamodb_table" "global_registry" {
  name           = "domain-plus-registry"
  billing_mode   = "PAY_PER_REQUEST"
  hash_key       = "path"
  
  attribute {
    name = "path"
    type = "S"
  }
  
  tags = {
    Name = "domain-plus-registry"
  }
}

# ==================== S3 BUCKET (Logs & Backups) ====================

resource "aws_s3_bucket" "domain_plus_logs" {
  bucket = "domain-plus-logs-${var.environment}-${data.aws_caller_identity.current.account_id}"
  
  tags = {
    Name = "domain-plus-logs"
  }
}

resource "aws_s3_bucket_versioning" "domain_plus_logs" {
  bucket = aws_s3_bucket.domain_plus_logs.id
  
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_server_side_encryption_configuration" "domain_plus_logs" {
  bucket = aws_s3_bucket.domain_plus_logs.id
  
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

# ==================== IAM ROLES & POLICIES ====================

resource "aws_iam_role" "ec2_role" {
  name = "domain-plus-ec2-role"
  
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action = "sts:AssumeRole"
      Effect = "Allow"
      Principal = {
        Service = "ec2.amazonaws.com"
      }
    }]
  })
}

resource "aws_iam_policy" "dynamodb_policy" {
  name = "domain-plus-dynamodb-policy"
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "dynamodb:PutItem",
        "dynamodb:GetItem",
        "dynamodb:Query",
        "dynamodb:Scan",
        "dynamodb:UpdateItem",
        "dynamodb:DeleteItem"
      ]
      Resource = aws_dynamodb_table.global_registry.arn
    }]
  })
}

resource "aws_iam_policy" "s3_policy" {
  name = "domain-plus-s3-policy"
  
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect = "Allow"
      Action = [
        "s3:PutObject",
        "s3:GetObject",
        "s3:ListBucket"
      ]
      Resource = [
        aws_s3_bucket.domain_plus_logs.arn,
        "${aws_s3_bucket.domain_plus_logs.arn}/*"
      ]
    }]
  })
}

resource "aws_iam_role_policy_attachment" "ec2_dynamodb" {
  role       = aws_iam_role.ec2_role.name
  policy_arn = aws_iam_policy.dynamodb_policy.arn
}

resource "aws_iam_role_policy_attachment" "ec2_s3" {
  role       = aws_iam_role.ec2_role.name
  policy_arn = aws_iam_policy.s3_policy.arn
}

resource "aws_iam_instance_profile" "ec2_profile" {
  name = "domain-plus-profile"
  role = aws_iam_role.ec2_role.name
}

# ==================== CLOUDWATCH LOG GROUP ====================

resource "aws_cloudwatch_log_group" "domain_plus" {
  name              = "/aws/domain-plus"
  retention_in_days = 7
  
  tags = {
    Name = "domain-plus-logs"
  }
}

# ==================== DATA SOURCES ====================

data "aws_caller_identity" "current" {}

data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"]
  
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd/ubuntu-jammy-22.04-amd64-server-*"]
  }
}