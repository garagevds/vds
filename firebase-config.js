rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    // Replace this with the exact email of the account you create for the site administrator.
    function isAdmin() {
      return request.auth != null
        && request.auth.token.email == "markyrenz4@gmail.com";
    }

    match /cars/{carId} {
      // Public visitors can read only active public listings.
      allow read: if (isAdmin() || (resource.data.active == true));
      allow create, update, delete: if isAdmin();
    }

    match /inquiries/{inquiryId} {
      // Visitors can submit a limited inquiry. Only admin can read/update/delete.
      allow create: if request.resource.data.keys().hasOnly([
          "name", "email", "interest", "message", "status", "source", "createdAt"
        ])
        && request.resource.data.name is string
        && request.resource.data.name.size() >= 2
        && request.resource.data.name.size() <= 80
        && request.resource.data.email is string
        && request.resource.data.email.size() <= 160
        && request.resource.data.interest is string
        && request.resource.data.message is string
        && request.resource.data.message.size() >= 10
        && request.resource.data.message.size() <= 2000
        && request.resource.data.status == "new"
        && request.resource.data.createdAt == request.time;
      allow read, update, delete: if isAdmin();
    }

    match /siteEvents/{eventId} {
      allow create: if request.resource.data.keys().hasOnly([
          "type", "vehicleId", "interest", "createdAt"
        ])
        && request.resource.data.type in ["vehicle_view", "inquiry_submitted", "page_view"]
        && request.resource.data.createdAt == request.time;
      allow read: if isAdmin();
      allow update, delete: if isAdmin();
    }
  }
}
