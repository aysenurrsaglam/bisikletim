# Seven-minute demonstration

## Preparation

Follow the root README. Set a private DEMO_PASSWORD before seeding. Keep the browser on the same hostname. Open the [home page](http://localhost:5180) and have two small JPEG, PNG or WebP files ready. The bundled illustration is a safe classroom example. Sign out between roles. The internal dashboard shows Demo Verileri and demo rows are marked individually.

## Walkthrough

1. **Explore** the İzmir map. Turn parking off, inspect a line and search for a named path. Explain that municipal lines and the OSM point subset have different coverage.
2. **Report** through Arıza Bildir. Select Bisiklet yolu hasarı and Bornova. Pick a point on the map or enter its coordinates. Describe a crack using at least 10 characters. Attach a sample photo and submit. Point out that the confirmation contains no public case number.
3. **Triage** as supervisor@bisikletim.test. Open Arıza Bildirimleri, search for your description and open the latest row. Select Kullanılamıyor, start the review and confirm. Explain the score. Select a different final priority, approve and assign Ada Örnek. Use the instruction field to request a photo of the repaired surface.
4. **Work** as worker@bisikletim.test. Open the assignment from Görevlerim, start it and attach a photo plus a maintenance description. Send it for review. The state is Kontrol Bekliyor. Another worker has no access to this case.
5. **Review** as the supervisor. Optionally choose Düzeltme İste and enter a reason. The worker must submit the correction with fresh evidence. Choose Bakımı Onayla to close the case. Check the new maintenance entry and timeline.
6. **Measure** as admin@bisikletim.test. Open Raporlar ve Analizler, filter Bornova and Çözüldü, then compare completed counts, personnel, response time and resolution time. Clear filters. Show the staff editor without changing your own account.

Use a second fresh report to demonstrate rejection. Select a severity, start review, choose Reddet and provide a reason. A rejected case leaves the pending queue without creating a task.

## Useful explanations

The original priority and the supervisor decision are stored separately. Response measures time until first start. Resolution measures time through verification. Only final approval adds maintenance history. The program records actual application submissions, while seeded history is fictional. Refreshing the seed does not erase classroom submissions.
