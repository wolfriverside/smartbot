#include <Servo.h>

const int NUM_SERVOS = 6;
Servo servos[NUM_SERVOS];
// 對應 Joint 1 到 Joint 6 的 Pin 腳 (Arduino UNO R4 PWM 腳位)
int servoPins[NUM_SERVOS] = {3, 5, 6, 9, 10, 11};

// 【新增】用於非阻塞平滑移動的狀態陣列
int currentAngle[NUM_SERVOS];
int targetAngle[NUM_SERVOS];
unsigned long lastMoveTime[NUM_SERVOS];
const int MOVE_DELAY = 15; // 控制平滑移動速度，越大越慢 (單位：毫秒/度) - 改為 15 更柔和

void setup() {
  Serial.begin(115200);
  
  for (int i = 0; i < NUM_SERVOS; i++) {
    // 【重心保護設定】Joint 2 (index 1) 初始角度為 25，Joint 3 (index 2) 為 0，其餘 90
    int initialAngle = (i == 1) ? 25 : ((i == 2) ? 0 : 90);
    
    servos[i].attach(servoPins[i]);
    
    // 【終極解法】：因為 UNO R4 的 attach() 會強制預設發出 90 度的 PWM
    // 所以我們在軟體端「承認」它目前在 90 度，然後將「目標」設為 initialAngle
    // 這樣在 loop() 開始運作時，它就會「平滑且緩慢」地從 90 度收折回 0 度！
    currentAngle[i] = 90;
    targetAngle[i] = initialAngle;
    
    lastMoveTime[i] = millis();
    // 啟動時加入延遲，確保不會同時暴衝
    delay(1000); 
  }
  Serial.println("System Start: 6DOF Arm Ready.");
}

void loop() {
  // 1. 非阻塞式讀取 Serial 指令
  if (Serial.available() > 0) {
    String input = Serial.readStringUntil('\n');
    input.trim();
    if (input.length() == 0) return;
    
    // 處理揮手巨集 (Wave Demo)
    if (input == "W" || input == "w") {
      Serial.println("Command Received: Wave!");
      
      // 先把手腕 (Joint 4) 抬高準備揮手 (10 度為上)，放慢速度(10)
      smoothMove(servos[3], currentAngle[3], 10, 10);
      
      // 揮手動作：扭動手腕 (Joint 5)，縮小擺動幅度並改為兩次，總時長縮短但不失優雅
      for (int w = 0; w < 2; w++) {
        smoothMove(servos[4], currentAngle[4], 120, 8); // 往左小扭
        currentAngle[4] = 120;
        delay(50);
        smoothMove(servos[4], currentAngle[4], 60, 8);  // 往右小扭
        currentAngle[4] = 60;
        delay(50);
      }
      // 手腕扭動回正
      smoothMove(servos[4], currentAngle[4], 90, 8);
      currentAngle[4] = 90;
      targetAngle[4] = 90;

      // 手腕放下回到水平 (60 度為水平)，放慢速度(10)
      smoothMove(servos[3], 10, 60, 10);
      currentAngle[3] = 60;
      targetAngle[3] = 60;
      
      return;
    }
    
    // 處理歸零巨集 (Center All)
    if (input == "C" || input == "c") {
      Serial.println("Command Received: Center All!");
      for (int i = 0; i < NUM_SERVOS; i++) {
        int target = (i == 1) ? 25 : ((i == 2) ? 0 : 90); // Joint 2 回歸 25，Joint 3 回歸 0，其餘 90
        smoothMove(servos[i], currentAngle[i], target, 5);
        currentAngle[i] = target;
        targetAngle[i] = target;
      }
      return;
    }

    // 處理單一關節角度指令，格式例如 "1:120"
    int colonIndex = input.indexOf(':');
    if (colonIndex > 0) {
      int jointId = input.substring(0, colonIndex).toInt();
      int tAngle = input.substring(colonIndex + 1).toInt();
      
      if (jointId >= 1 && jointId <= NUM_SERVOS) {
        int index = jointId - 1; // 陣列索引 0 到 5
        targetAngle[index] = constrain(tAngle, 0, 180);
        Serial.print("Target set for Joint ");
        Serial.print(jointId);
        Serial.print(" to ");
        Serial.println(targetAngle[index]);
      }
    }
  }

  // 2. 【核心修正】非阻塞式平滑移動 (完全消除暴衝！)
  // 不論您網頁滑鼠拉多快，這裡都會乖乖地、順暢地「1度1度」走到目標
  unsigned long currentMillis = millis();
  for (int i = 0; i < NUM_SERVOS; i++) {
    if (currentAngle[i] != targetAngle[i]) {
      if (currentMillis - lastMoveTime[i] >= MOVE_DELAY) {
        lastMoveTime[i] = currentMillis;
        
        if (currentAngle[i] < targetAngle[i]) {
          currentAngle[i]++;
        } else {
          currentAngle[i]--;
        }
        
        servos[i].write(currentAngle[i]);
      }
    }
  }
}

// --- 保留給巨集使用的傳統平滑函數 (會阻塞) ---
void smoothMove(Servo &servo, int currentPos, int targetPos, int speedDelay) {
  if (currentPos < targetPos) {
    for (int pos = currentPos; pos <= targetPos; pos += 1) {
      servo.write(pos);
      delay(speedDelay);
    }
  } else {
    for (int pos = currentPos; pos >= targetPos; pos -= 1) {
      servo.write(pos);
      delay(speedDelay);
    }
  }
}
