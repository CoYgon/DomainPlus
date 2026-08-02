# terraform/README.md - Domain+ Terraform Kullanım Kılavuzu

## Genel Bakış

Bu Terraform yapılandırması, Domain+ projesini AWS üzerinde tam altyapı olarak deploy eder.

## Ne Deploy Edilir?

### Ağ Yapısı (Networking)
- VPC (10.0.0.0/16)
- 2 Public Subnet (Availability Zones)
- 2 Private Subnet
- Internet Gateway
- Route Tables

### Güvenlik Grupları (Security Groups)
- **PTTP SG**: 2600, 2601, 2602, 2700, 2701 portları
- **Web SG**: 80, 443, 8080 portları
- **Database SG**: 5432 (PostgreSQL), 6379 (Redis)

### Compute
- 2x EC2 Instance (Primary + Backup)
- Elastic IP
- IAM Role & Instance Profile

### Load Balancer
- Application Load Balancer
- Target Groups (PTTP:2600, Web:8080)
- Listeners (80, 2600)

### Storage & Database
- DynamoDB Table (Global Registry için)
- S3 Bucket (Logs & Backups)
- EBS Volumes

### Monitoring
- CloudWatch Log Group

## Kullanım

### 1. Terraform İndirme
```bash
cd terraform
terraform init
```

### 2. Planı Görüntüleme
```bash
terraform plan -var="environment=production"
```

### 3. Deploy Etme
```bash
terraform apply -var="environment=production"
```

### 4. Çıktıları Görme
```bash
terraform output
```

## Değişkenler

```bash
# Özel değerlerle deploy
terraform apply \
  -var="aws_region=eu-central-1" \
  -var="instance_type=t3.medium" \
  -var="environment=staging"
```

## Output Örnekleri

```
server_endpoints = {
  "p2p_tcp" = "tcp://52.123.456.789:2700"
  "p2p_udp" = "udp://52.123.456.789:2701"
  "phttps" = "tls://52.123.456.789:2602"
  "pttp" = "tcp://52.123.456.789:2600"
  "web" = "http://52.123.456.789:8080"
  "zrrps" = "udp://52.123.456.789:2601"
}

connection_info = {
  "alb_dns" = "domain-plus-lb-123456789.eu-west-1.elb.amazonaws.com"
  "server_public_ip" = "52.123.456.789"
  "ssh_command" = "ssh ubuntu@52.123.456.789"
}
```

## EC2'ye Domain+ Kurulumu

Deploy edilen EC2'dе manuel kurulum:

```bash
# SSH ile bağlan
ssh ubuntu@<server_ip>

# Domain+ indir ve kur
git clone <domain-plus-repo>
cd domain-plus
npm install

# Portları aç
sudo ufw allow 2600/tcp
sudo ufw allow 2601/udp
sudo ufw allow 2602/tcp
sudo ufw allow 2700/tcp
sudo ufw allow 2701/udp
sudo ufw allow 8080/tcp

# Servisi başlat
npm start
```

## Cleanup

```bash
terraform destroy -var="environment=production"
```

## Önemli Notlar

- DynamoDB pay-per-request mode kullanır
- S3 bucket versioning ve encryption aktif
- EC2'ye IAM role ile DynamoDB ve S3 erişimi sağlanır
- Load Balancer health check'leri 30 saniyede bir çalışır