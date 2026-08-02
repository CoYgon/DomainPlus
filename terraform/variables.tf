# terraform/variables.tf - Domain+ Terraform Değişkenleri

# ==================== GENEL AYARLAR ====================

variable "aws_region" {
  description = "AWS Bölgesi"
  type        = string
  default     = "eu-west-1"
}

variable "environment" {
  description = "Ortam adı (production, staging, development)"
  type        = string
  default     = "production"
}

variable "project_name" {
  description = "Proje adı"
  type        = string
  default     = "domain-plus"
}

# ==================== AĞ AYARLARI ====================

variable "vpc_cidr" {
  description = "VPC CIDR bloğu"
  type        = string
  default     = "10.0.0.0/16"
}

variable "public_subnet_cidrs" {
  description = "Public subnet CIDR'ları"
  type        = list(string)
  default     = ["10.0.1.0/24", "10.0.2.0/24"]
}

variable "private_subnet_cidrs" {
  description = "Private subnet CIDR'ları"
  type        = list(string)
  default     = ["10.0.10.0/24", "10.0.11.0/24"]
}

variable "availability_zones" {
  description = "Availability Zone'lar"
  type        = list(string)
  default     = ["eu-west-1a", "eu-west-1b"]
}

# ==================== EC2 AYARLARI ====================

variable "ami_id" {
  description = "EC2 AMI ID (varsayılan: Ubuntu 22.04)"
  type        = string
  default     = "ami-0c4e618628a7b9e3e"  # Ubuntu 22.04 - eu-west-1
}

variable "instance_type" {
  description = "EC2 Instance tipi"
  type        = string
  default     = "t3.small"
}

variable "key_name" {
  description = "SSH key pair adı"
  type        = string
  default     = "domain-plus-key"
}

# ==================== STORAGE AYARLARI ====================

variable "ebs_volume_size" {
  description = "EBS volume boyutu (GB)"
  type        = number
  default     = 20
}

variable "ebs_volume_type" {
  description = "EBS volume tipi"
  type        = string
  default     = "gp3"
}

# ==================== DOMAIN+ PORT AYARLARI ====================

variable "pttp_port" {
  description = "PTTP TCP port"
  type        = number
  default     = 2600
}

variable "zrrps_port" {
  description = "ZRRPS UDP port"
  type        = number
  default     = 2601
}

variable "phttps_port" {
  description = "PHTTPS TLS port"
  type        = number
  default     = 2602
}

variable "p2p_tcp_port" {
  description = "P2P TCP port"
  type        = number
  default     = 2700
}

variable "p2p_udp_port" {
  description = "P2P UDP port"
  type        = number
  default     = 2701
}

variable "web_port" {
  description = "Web sunucu port"
  type        = number
  default     = 8080
}

# ==================== YEDEKLEME AYARLARI ====================

variable "backup_enabled" {
  description = "Otomatik yedekleme aktif"
  type        = bool
  default     = true
}

variable "backup_retention_days" {
  description = "Yedekleme saklama süresi (gün)"
  type        = number
  default     = 7
}

# ==================== MONITORING AYARLARI ====================

variable "enable_monitoring" {
  description = "CloudWatch monitoring aktif"
  type        = bool
  default     = true
}

variable "log_retention_days" {
  description = "Log saklama süresi (gün)"
  type        = number
  default     = 7
}

# ==================== GÜVENLİK AYARLARI ====================

variable "allowed_cidr_blocks" {
  description = "İzin verilen CIDR blokları"
  type        = list(string)
  default     = ["0.0.0.0/0"]
}

variable "enable_deletion_protection" {
  description = "Silme koruması aktif"
  type        = bool
  default     = false
}

# ==================== TAGLER ====================

variable "common_tags" {
  description = "Ortak tagler"
  type        = map(string)
  default     = {
    Project     = "DomainPlus"
    ManagedBy   = "Terraform"
    Environment = "production"
  }
}