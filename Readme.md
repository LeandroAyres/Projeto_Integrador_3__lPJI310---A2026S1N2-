# 🌱 Monitoramento de Energia e Nível de Água - Mini Estufa

[![UNIVESP](https://img.shields.io/badge/UNIVESP-PI%205-blue)](https://univesp.br)
[![Firebase](https://img.shields.io/badge/Firebase-Realtime%20DB-orange)](https://firebase.google.com)
[![ESP32](https://img.shields.io/badge/ESP32-Arduino-red)](https://espressif.com)

Sistema completo para monitoramento remoto de parâmetros elétricos e nível de água de uma mini estufa, desenvolvido como Projeto Integrador 5 da UNIVESP.

## 📋 Índice

- [Visão Geral](#visão-geral)
- [Funcionalidades](#funcionalidades)
- [Hardware Utilizado](#hardware-utilizado)
- [Pré-requisitos](#pré-requisitos)
- [Instalação e Configuração](#instalação-e-configuração)
- [Estrutura do Projeto](#estrutura-do-projeto)
- [Uso do Dashboard](#uso-do-dashboard)
- [Firebase Realtime Database](#firebase-realtime-database)
- [ESP32 Firmware](#esp32-firmware)
- [Solução de Problemas](#solução-de-problemas)
- [Contribuições](#contribuições)
- [Licença](#licença)

## 🎯 Visão Geral

Este projeto consiste em dois componentes principais:

1. **Firmware para ESP32** - Coleta dados dos sensores e envia para o Firebase
2. **Dashboard Web** - Visualização em tempo real dos dados com gráficos e análises

### Sensores Monitorados:
- **PZEM-004T v3.0**: Tensão, Corrente, Potência, Energia, Frequência, Fator Potência
- **VL53L0X**: Nível de água no reservatório (sensor de distância a laser)

## ✨ Funcionalidades

### Dashboard Web
- 📊 Visualização em tempo real de todos os parâmetros
- 📈 Gráficos interativos de consumo e potência
- 💰 Cálculo automático de custos de energia (com configuração de tarifa)
- 💧 Indicador visual do nível de água com alertas (nível < 20%)
- 📅 Histórico completo com exportação CSV
- 🔐 Autenticação via Firebase Auth
- 📱 Design responsivo (funciona em desktop e mobile)

### ESP32 Firmware
- 🔄 Leituras automáticas a cada 10 segundos
- 📤 Envio para Firebase Realtime Database
- 💾 Backup de histórico a cada minuto
- 📧 Sistema de alertas por e-mail (simulado)
- 💚 Heartbeat para monitoramento de conexão

## 🛠 Hardware Utilizado

| Componente | Especificação | Função |
|------------|---------------|--------|
| ESP32 | DOIT ESP32 DEVKIT V1 | Microcontrolador principal |
| PZEM-004T | v3.0 | Medição de parâmetros elétricos |
| VL53L0X | Sensor ToF Laser | Medição de distância/nível |
| Fonte | 5V/2A | Alimentação |
| Jumpers | - | Conexões |

### Conexões: