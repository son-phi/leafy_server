/**
 * Import function triggers from their respective submodules:
 *
 * const {onCall} = require("firebase-functions/v2/https");
 * const {onDocumentWritten} = require("firebase-functions/v2/firestore");
 *
 * See a full list of supported triggers at https://firebase.google.com/docs/functions
 */

// const {setGlobalOptions} = require("firebase-functions");
// const {onRequest} = require("firebase-functions/https");
// const logger = require("firebase-functions/logger");

// For cost control, you can set the maximum number of containers that can be
// running at the same time. This helps mitigate the impact of unexpected
// traffic spikes by instead downgrading performance. This limit is a
// per-function limit. You can override the limit for each function using the
// `maxInstances` option in the function's options, e.g.
// `onRequest({ maxInstances: 5 }, (req, res) => { ... })`.
// NOTE: setGlobalOptions does not apply to functions using the v1 API. V1
// functions should each use functions.runWith({ maxInstances: 10 }) instead.
// In the v1 API, each function can only serve one request per container, so
// this will be the maximum concurrent request count.
// setGlobalOptions({ maxInstances: 10 });

// Create and deploy your first functions
// https://firebase.google.com/docs/functions/get-started

// exports.helloWorld = onRequest((request, response) => {
//   logger.info("Hello logs!", {structuredData: true});
//   response.send("Hello from Firebase!");
// });

const functions = require("firebase-functions/v1");
const admin = require("firebase-admin");
admin.initializeApp();

const db = admin.firestore();

// 1. Hàm TỰ ĐỘNG CỘNG ĐIỂM khi user thêm cây
exports.onUserPlantCreated = functions.firestore
    .document('users/{userId}/user_plants/{docId}') // Lắng nghe đường dẫn này
    .onCreate(async (snap, context) => {
        // Lấy dữ liệu của cây vừa được thêm
        const userPlant = snap.data();
        
        // Lấy ID loài cây (plantId là Int, ví dụ: 1, 2, 3...)
        // Lưu ý: Document ID trong collection 'plants' phải khớp với plantId này
        const speciesId = String(userPlant.plantId); 

        if (!speciesId) return null;

        const plantRef = db.collection('plants').doc(speciesId);

        try {
            // Dùng FieldValue.increment để cộng nguyên tử (không bị lỗi khi nhiều người cùng cộng)
            await plantRef.update({
                popularity: admin.firestore.FieldValue.increment(1)
            });
            console.log(`Đã +1 popularity cho cây ID: ${speciesId}`);
        } catch (error) {
            console.error("Lỗi cập nhật popularity:", error);
        }
        return null;
    });

// 2. Hàm TỰ ĐỘNG TRỪ ĐIỂM khi user xóa cây
exports.onUserPlantDeleted = functions.firestore
    .document('users/{userId}/user_plants/{docId}')
    .onDelete(async (snap, context) => {
        const userPlant = snap.data();
        const speciesId = String(userPlant.plantId);

        if (!speciesId) return null;

        const plantRef = db.collection('plants').doc(speciesId);

        try {
            await plantRef.update({
                popularity: admin.firestore.FieldValue.increment(-1)
            });
            console.log(`Đã -1 popularity cho cây ID: ${speciesId}`);
        } catch (error) {
            console.error("Lỗi trừ popularity:", error);
        }
        return null;
    });

// --- HÀM 3: MỚI (FCM) ---
exports.sendTaskNotification = functions.firestore
    .document("gardens/{gardenId}/tasks/{taskId}")
    .onCreate(async (snap, context) => {
        const taskData = snap.data();
        const gardenId = taskData.gardenId;

        if (!gardenId) {
            console.log("Task cá nhân. Không gửi FCM.");
            return null;
        }

        const payload = {
            notification: {
                title: "🌱 Nhiệm vụ mới trong Vườn Gia Đình!",
                body: `Nhiệm vụ "${taskData.type || "chăm sóc"}" vừa được thêm vào vườn.`,
                sound: "default"
            },
            data: {
                taskId: context.params.taskId,
                screen: "TasksFragment",
                click_action: "FLUTTER_NOTIFICATION_CLICK"
            }
        };

        const topicName = `garden_${gardenId}`;

        try {
            const response = await admin.messaging().sendToTopic(topicName, payload);
            console.log(`FCM SUCCESS: Gửi thông báo cho topic: ${topicName}`, response);
            return response;
        } catch (error) {
            console.error("FCM ERROR: Lỗi khi gửi thông báo:", error);
            return null;
        }
    });