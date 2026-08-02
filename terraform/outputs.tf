# terraform/outputs.tf - Domain+ Terraform Çıktıları

# ==================== AĞ ÇIKTILARI ====================

output "vpc_id" {
  description = "VPC ID"
  value       = aws_vpc.main.id
}

output "vpc_cidr" {
  description = "VPC CIDR bloğu"
  value       = aws_vpc.main.cidr_block
}

output "public_subnet_ids" {
  description = "Public subnet ID'leri"
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "Private subnet ID'leri"
  value       = aws_subnet.private[*].id
}

output "internet_gateway_id" {
  description = "Internet Gateway ID"
  value       = aws_internet_gateway.main.id
}

# ==================== GÜVENLİK GRUPLARI ====================

output "pttp_security_group_id" {
  description = "PTTP güvenlik grubu ID"
  value       = aws_security_group.pttp.id
}

output "web_security_group_id" {
  description = "Web güvenlik grubu ID"
  value       = aws_security_group.web.id
}

output "database_security_group_id" {
  description = "Database güvenlik grubu ID"
  value       = aws_security_group.database.id
}

# ==================== EC2 INSTANCE ÇIKTILARI ====================

output "domain_plus_server_id" {
  description = "Domain+ primary server EC2 ID"
  value       = aws_instance.domain_plus_server.id
}

output "domain_plus_server_public_ip" {
  description = "Domain+ server public IP"
  value       = aws_instance.domain_plus_server.public_ip
}

output "domain_plus_server_private_ip" {
  description = "Domain+ server private IP"
  value       = aws_instance.domain_plus_server.private_ip
}

output "domain_plus_backup_id" {
  description = "Domain+ backup server EC2 ID"
  value       = aws_instance.domain_plus_backup.id
}

output "domain_plus_backup_public_ip" {
  description = "Domain+ backup server public IP"
  value       = aws_instance.domain_plus_backup.public_ip
}

# ==================== ELASTIC IP ====================

output "server_eip" {
  description = "Server Elastic IP"
  value       = aws_eip.server.public_ip
}

# ==================== LOAD BALANCER ====================

output "alb_arn" {
  description = "Application Load Balancer ARN"
  value       = aws_lb.main.arn
}

output "alb_dns_name" {
  description = "Application Load Balancer DNS"
  value       = aws_lb.main.dns_name
}

output "alb_zone_id" {
  description = "Application Load Balancer Zone ID"
  value       = aws_lb.main.zone_id
}

output "pttp_target_group_arn" {
  description = "PTTP Target Group ARN"
  value       = aws_lb_target_group.pttp.arn
}

output "web_target_group_arn" {
  description = "Web Target Group ARN"
  value       = aws_lb_target_group.web.arn
}

# ==================== DYNAMODB ====================

output "dynamodb_table_name" {
  description = "Global Registry DynamoDB table adı"
  value       = aws_dynamodb_table.global_registry.name
}

output "dynamodb_table_arn" {
  description = "Global Registry DynamoDB table ARN"
  value       = aws_dynamodb_table.global_registry.arn
}

# ==================== S3 ====================

output "logs_bucket_name" {
  description = "Logs S3 bucket adı"
  value       = aws_s3_bucket.domain_plus_logs.id
}

output "logs_bucket_arn" {
  description = "Logs S3 bucket ARN"
  value       = aws_s3_bucket.domain_plus_logs.arn
}

# ==================== IAM ====================

output "ec2_role_arn" {
  description = "EC2 IAM Role ARN"
  value       = aws_iam_role.ec2_role.arn
}

output "ec2_instance_profile_name" {
  description = "EC2 Instance Profile adı"
  value       = aws_iam_instance_profile.ec2_profile.name
}

# ==================== CLOUDWATCH ====================

output "log_group_name" {
  description = "CloudWatch Log Group adı"
  value       = aws_cloudwatch_log_group.domain_plus.name
}

# ==================== ÖZET ÇIKTILAR ====================

output "server_endpoints" {
  description = "Domain+ server endpoint'leri"
  value = {
    pttp   = "tcp://${aws_eip.server.public_ip}:2600"
    zrrps  = "udp://${aws_eip.server.public_ip}:2601"
    phttps = "tls://${aws_eip.server.public_ip}:2602"
    p2p_tcp = "tcp://${aws_eip.server.public_ip}:2700"
    p2p_udp = "udp://${aws_eip.server.public_ip}:2701"
    web    = "http://${aws_eip.server.public_ip}:8080"
    alb    = "http://${aws_lb.main.dns_name}"
  }
}

output "connection_info" {
  description = "Bağlantı bilgileri"
  value = {
    server_public_ip    = aws_eip.server.public_ip
    alb_dns             = aws_lb.main.dns_name
    ssh_command         = "ssh ubuntu@${aws_eip.server.public_ip}"
    region              = var.aws_region
    availability_zones  = var.availability_zones
  }
}